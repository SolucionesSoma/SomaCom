import os
import random
import re
import tempfile
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Iterable

import requests
from django.conf import settings
from django.utils import timezone
from django.utils.html import strip_tags
from openpyxl import load_workbook
from PIL import Image, UnidentifiedImageError


def to_whatsapp_jid(phone: str) -> str:
    digits = re.sub(r"\D+", "", phone or "")
    if not digits:
        return ""
    if digits.endswith("@s.whatsapp.net"):
        return digits
    return f"{digits}@s.whatsapp.net"


def build_random_schedule(total: int, start_at: datetime, end_at: datetime) -> list[datetime]:
    if total <= 0:
        return []
    if total == 1:
        return [start_at]

    total_seconds = max(1, int((end_at - start_at).total_seconds()))
    random_positions = sorted(random.random() for _ in range(total))
    schedule = [start_at + timedelta(seconds=int(p * total_seconds)) for p in random_positions]

    # Guarantee monotonic timestamps to avoid too many equal seconds.
    for i in range(1, len(schedule)):
        if schedule[i] <= schedule[i - 1]:
            schedule[i] = min(end_at, schedule[i - 1] + timedelta(seconds=1))
    return schedule


@dataclass
class ParsedContactRow:
    name: str
    phone: str
    notes: str


def parse_contacts_excel(file_obj) -> list[ParsedContactRow]:
    workbook = load_workbook(file_obj, data_only=True)
    sheet = workbook.active

    rows = list(sheet.iter_rows(values_only=True))
    if not rows:
        return []

    header = [str(c).strip().lower() if c is not None else "" for c in rows[0]]
    idx_name = _find_header_index(header, ["name", "nombre"])
    idx_phone = _find_header_index(header, ["phone", "telefono", "teléfono", "celular"])
    idx_notes = _find_header_index(header, ["notes", "nota", "notas", "observacion", "observación"], required=False)

    parsed: list[ParsedContactRow] = []
    for row in rows[1:]:
        name = _clean_cell(_cell(row, idx_name))
        phone = re.sub(r"\D+", "", _cell(row, idx_phone))
        notes = _clean_cell(_cell(row, idx_notes)) if idx_notes is not None else ""
        if not phone:
            continue
        if not name:
            name = phone
        parsed.append(ParsedContactRow(name=name, phone=phone, notes=notes))
    return parsed


def _find_header_index(header: list[str], variants: Iterable[str], required: bool = True):
    variants_set = set(variants)
    for i, value in enumerate(header):
        if value in variants_set:
            return i
    if required:
        raise ValueError(f"No se encontró columna requerida. Use una de: {', '.join(variants)}")
    return None


def _cell(row, idx):
    if idx is None or idx >= len(row):
        return ""
    value = row[idx]
    return "" if value is None else str(value).strip()


def _clean_cell(value: str) -> str:
    cleaned = strip_tags((value or "").strip())
    return re.sub(r"[\x00-\x08\x0B\x0C\x0E-\x1F]", "", cleaned)


def _prepare_image_upload(image_path: str) -> tuple[str, str, str, bool]:
    try:
        with Image.open(image_path) as image:
            detected_format = (image.format or "").upper()
    except UnidentifiedImageError as exc:
        raise ValueError("No se pudo procesar la imagen cargada.") from exc

    if detected_format in {"JPG", "JPEG"}:
        return image_path, os.path.basename(image_path), "image/jpeg", False
    if detected_format == "PNG":
        return image_path, os.path.basename(image_path), "image/png", False

    # Normalize unsupported formats (e.g. WEBP/HEIC) to PNG before sending.
    with Image.open(image_path) as image:
        converted = image.convert("RGBA") if image.mode in {"P", "LA"} else image
        tmp_file = tempfile.NamedTemporaryFile(prefix="campaign_", suffix=".png", delete=False)
        tmp_path = tmp_file.name
        tmp_file.close()
        converted.save(tmp_path, format="PNG")

    return tmp_path, os.path.basename(tmp_path), "image/png", True


class GowaClient:
    def __init__(self):
        self.base_url = settings.GOWA_BASE_URL.rstrip("/")
        self.base_path = settings.GOWA_API_BASE_PATH.strip("/")
        self.device_id = settings.GOWA_DEVICE_ID
        self.auth = None
        if settings.GOWA_BASIC_AUTH and ":" in settings.GOWA_BASIC_AUTH:
            username, password = settings.GOWA_BASIC_AUTH.split(":", 1)
            self.auth = (username, password)

    def _build_url(self, path: str) -> str:
        normalized_path = path if path.startswith("/") else f"/{path}"
        if self.base_path:
            return f"{self.base_url}/{self.base_path}{normalized_path}"
        return f"{self.base_url}{normalized_path}"

    def _build_headers(self, device_id: str | None = None) -> dict:
        headers = {}
        effective_device_id = device_id or self.device_id
        if effective_device_id:
            headers["X-Device-Id"] = effective_device_id
        return headers

    def request_json(self, method: str, path: str, *, device_id: str | None = None, **kwargs):
        response = requests.request(
            method=method.upper(),
            url=self._build_url(path),
            headers=self._build_headers(device_id=device_id),
            auth=self.auth,
            timeout=kwargs.pop("timeout", 30),
            **kwargs,
        )
        response.raise_for_status()
        return response.json()

    def create_device(self, device_id: str = ""):
        payload = {"device_id": device_id} if device_id else {}
        return self.request_json("post", "/devices", json=payload)

    def list_devices(self):
        return self.request_json("get", "/devices")

    def device_status(self, device_id: str):
        return self.request_json("get", f"/devices/{device_id}/status")

    def login_qr(self, device_id: str):
        return self.request_json("get", "/app/login", device_id=device_id)

    def login_with_code(self, device_id: str, phone: str):
        return self.request_json("get", "/app/login-with-code", device_id=device_id, params={"phone": phone})

    def websocket_url(self, device_id: str):
        ws_base_url = settings.GOWA_WS_BASE_URL.strip()
        if not ws_base_url:
            ws_base_url = self.base_url.replace("https://", "wss://").replace("http://", "ws://")
            if self.base_path:
                ws_base_url = f"{ws_base_url}/{self.base_path}"
        return f"{ws_base_url.rstrip('/')}/ws?device_id={device_id}"

    def send_campaign_message(self, phone: str, text: str, link: str, image_field, device_id: str = ""):
        phone_jid = to_whatsapp_jid(phone)
        headers = self._build_headers(device_id=device_id)
        if not phone_jid:
            raise ValueError("Teléfono vacío o inválido.")

        if settings.GOWA_VALIDATE_PHONE_BEFORE_SEND:
            check = self.request_json(
                "get",
                "/user/check",
                device_id=device_id,
                params={"phone": re.sub(r"\D+", "", phone)},
            )
            is_on_whatsapp = bool((check.get("results") or {}).get("is_on_whatsapp"))
            if not is_on_whatsapp:
                raise ValueError(f"El número {phone} no está registrado en WhatsApp.")

        if image_field:
            image_path = image_field.path
            upload_path, upload_name, upload_mime, cleanup_temp = _prepare_image_upload(image_path)
            try:
                with open(upload_path, "rb") as f:
                    files = {"image": (upload_name, f, upload_mime)}
                    data = {"phone": phone_jid, "caption": self._merge_text_link(text, link)}
                    image_response = requests.post(
                        self._build_url("/send/image"),
                        data=data,
                        files=files,
                        headers=headers,
                        auth=self.auth,
                        timeout=60,
                    )
                    if image_response.status_code >= 400:
                        raise requests.HTTPError(
                            f"{image_response.status_code} Client Error: {image_response.text}",
                            response=image_response,
                        )
                    return image_response.json()
            finally:
                if cleanup_temp and os.path.exists(upload_path):
                    os.remove(upload_path)

        if link and text:
            payload = {"phone": phone_jid, "link": link, "caption": text}
            response = requests.post(
                self._build_url("/send/link"),
                json=payload,
                headers=headers,
                auth=self.auth,
                timeout=30,
            )
            if response.status_code >= 400:
                raise requests.HTTPError(
                    f"{response.status_code} Client Error: {response.text}",
                    response=response,
                )
            return response.json()

        body = text if text else link
        response = requests.post(
            self._build_url("/send/message"),
            json={"phone": phone_jid, "message": body},
            headers=headers,
            auth=self.auth,
            timeout=30,
        )
        if response.status_code >= 400:
            raise requests.HTTPError(
                f"{response.status_code} Client Error: {response.text}",
                response=response,
            )
        return response.json()

    @staticmethod
    def _merge_text_link(text: str, link: str):
        if text and link:
            return f"{text}\n{link}"
        return text or link or ""

    def send_text_message(self, phone: str, message: str, device_id: str = ""):
        phone_jid = to_whatsapp_jid(phone)
        if not phone_jid:
            raise ValueError("Teléfono vacío o inválido.")
        response = requests.post(
            self._build_url("/send/message"),
            json={"phone": phone_jid, "message": message},
            headers=self._build_headers(device_id=device_id),
            auth=self.auth,
            timeout=30,
        )
        if response.status_code >= 400:
            raise requests.HTTPError(
                f"{response.status_code} Client Error: {response.text}",
                response=response,
            )
        return response.json()


def mark_campaign_if_finished(campaign):
    pending = campaign.dispatches.filter(status="pending").exists()
    failed = campaign.dispatches.filter(status="failed").exists()
    if pending:
        return
    if failed:
        campaign.status = "failed"
    else:
        campaign.status = "completed"
    campaign.updated_at = timezone.now()
    campaign.save(update_fields=["status", "updated_at"])
