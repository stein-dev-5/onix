# Феникс — сайт

Лендинг и веб-кабинет. Сборка: `npm run build`, каталог `dist` раздаёт Go-сервер
из `SITE_DIR`. В dev-режиме `/v1` и `/download` проксируются на `localhost:8080`.

## APK и обновления

- Кнопки «Скачать APK» ведут на `/download/android` — этот маршрут Go-сервера
  отдаёт файл из `APK_PATH`.
- После сборки APK выполните `npm run publish:apk`: скрипт прочитает версию из
  `../onix-app/app.json`, посчитает размер и SHA-256 и обновит
  `public/downloads/android.json`. Этот файл читает приложение для автообновления.
- `APK_PUBLIC_URL` можно переопределить, если APK раздаётся с другого адреса.

---

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
