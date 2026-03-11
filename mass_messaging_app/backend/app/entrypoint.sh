#!/bin/sh
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  python manage.py migrate --noinput
fi

if [ "${RUN_CREATE_SUPERUSER:-true}" = "true" ]; then
  python manage.py create_default_superuser
fi

exec "$@"
