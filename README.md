# Invgate Reporting - scheduler

Pequeña estructura para programar consultas a la API de Invgate y guardar resultados.

Configuración rápida:

- Copiar `.env.example` a `.env` y completar si conviene.
- Editar `config.json` para definir tareas: `cron`, `weekdays`, `agents`, `endpoint`, `method`, `bodyTemplate`.

Ejecutar:

```
npm install
npm run start
# o para ejecutar las tareas una vez ahora:
npm run run-now
```

Notas:
- El `bodyTemplate` acepta placeholders `{{agent}}`, `{{from}}`, `{{to}}` que se reemplazan por la tarea.
- Las credenciales y base URL se toman de variables de entorno `INV_USER`, `INV_PASS`, `INV_BASE_URL`.
- Ajusta `endpoint` y `bodyTemplate` conforme a la documentación OLAP de Invgate: https://support.invgate.com/kb/view/article/identifier/88920537764c3e1bab07ef701862426
