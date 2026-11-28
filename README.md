# Antigravity Pet

Плавающий настольный питомец-компаньон для **Google Antigravity** на Windows — прозрачный оверлей поверх всех окон с живыми реакциями на события работы агента, быстрым окном запроса, голосовым вводом и панелью уведомлений.

[![Скачать ZIP для Windows](https://img.shields.io/badge/Скачать_ZIP_Windows_x64-2563eb?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/Hacker4876/antigravity-pet/releases/latest/download/Antigravity-Pet-Windows-x64.zip)
[![Скачать исходники ZIP](https://img.shields.io/badge/Скачать_исходники_ZIP-1e293b?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Hacker4876/antigravity-pet/archive/refs/heads/main.zip)

![Antigravity Pet preview](assets/preview.png)

## Возможности

- **Прозрачный оверлей поверх всех окон (Windows)** с точным клик-сквозь по пустым областям и сохранением позиции на экране.
- **Два переключаемых скина:**
  - `Cloud CLI >_` — объёмное голубое облачко с тёмным визором, мигающим курсором `>_` и отслеживанием курсора мыши.
  - `Antigravity Zero-G` — космический бот с переливающейся аурой, парящими руками и визором `✦_`.
- **Живые реакции на хуки Antigravity:**
  - `SessionStart` — приветствие.
  - `PreInvocation` / `PostInvocation` — состояние раздумий.
  - `PostToolUse` — реакция на терминал, редактирование кода, поиск и работу субагентов (или предупреждение при ошибке).
  - `Stop` — радостный прыжок, звёздочки, звуковой сигнал и новое уведомление на колокольчике.
  - Сон (`zZz…`) через 60 секунд бездействия.
- **Нижняя панель-пилюля:**
  - **Новый чат** — быстрый ввод промпта с выбором модели (`Flash` / `Pro` / `Flash Lite`). В автономном режиме копирует текст в буфер и выводит окно Antigravity на передний план (`Ctrl+V`), а при запуске из-под Antigravity создаёт чат напрямую через `ConversationService`.
  - **Голосовой ввод** — визуализатор микрофона и распознавание речи через `System.Speech` (или подсказка `Win+H`); **ПКМ** переключает звуки питомца.
  - **Уведомления** — синий счётчик непрочитанных событий и история завершённых задач и ошибок.
- **Синтезированные микро-звуки** (Web Audio API, без внешних аудиофайлов) и иконка в трее Windows.

## Требования

- Windows 10 / Windows 11
- Google Antigravity
- Node.js 18+ *(нужен только при запуске из исходников; для готового ZIP из Releases Node.js не требуется)*

## Быстрый старт

### Способ 1 — готовый ZIP (без установки Node.js)

1. Нажмите кнопку **«Скачать ZIP Windows x64»** выше (или скачайте архив `Antigravity-Pet-Windows-x64.zip` из раздела [Releases](https://github.com/Hacker4876/antigravity-pet/releases)).
2. Распакуйте архив в любую папку.
3. Один раз запустите `install-plugin.bat` — он установит плагин-мост для Antigravity.
4. Запустите **`Antigravity Pet.exe`**.

### Способ 2 — исходники ZIP в 1 клик (нужен Node.js 18+)

1. Нажмите **«Скачать исходники ZIP»** выше (`main.zip`).
2. Распакуйте архив и запустите **`install-and-run.bat`** — он сам установит зависимости, плагин и запустит питомца без консоли.

### Способ 3 — через Git (для разработчиков)

```powershell
git clone https://github.com/Hacker4876/antigravity-pet.git
cd antigravity-pet
npm install
npm run install-plugin
wscript.exe .\start-pet.vbs
```

> **Примечание для npm 11+:** если при `npm install` были пропущены postinstall-скрипты и бинарник `node_modules\electron\dist\electron.exe` не скачался автоматически, выполните:
> ```powershell
> node node_modules/electron/install.js
> ```

## Управление

| Действие | Результат |
| :--- | :--- |
| **Зажать ЛКМ и тянуть** | Переместить питомца в любую точку экрана |
| **Клик по питомцу** | Погладить (сердечки, эмоции и звук) |
| **Двойной клик по питомцу** | Переключить скин (`Cloud CLI >_` ↔ `Antigravity Zero-G`) |
| **ПКМ по питомцу или в трее** | Меню: выбор скина, поверх всех окон, звук, тест реакций, сброс позиции, выход |
| **Кнопка чата (слева)** | Открыть/закрыть быстрый промпт и список активности |
| **Кнопка волны (в центре)** | Голосовой ввод (**ПКМ** — вкл/выкл звук) |
| **Кнопка колокольчика (справа)** | Открыть/закрыть журнал уведомлений |

## Структура проекта

```text
├── .github/workflows/
│   └── release.yml                    # Автосборка Antigravity-Pet-Windows-x64.zip для Releases
├── assets/
│   └── preview.png                    # Превью виджета
├── plugin/
│   └── antigravity-pet/               # Плагин Antigravity (hooks.json + pet-hook.mjs)
├── scripts/
│   └── install-plugin.mjs             # Установщик плагина (Node.js)
├── src/
│   ├── main.js                        # Electron main-процесс, локальный мост 127.0.0.1:48765, трей
│   ├── preload.js                     # Безопасный IPC-мост
│   ├── voice-stt.ps1                  # Помощник голосового ввода (System.Speech)
│   └── renderer/
│       ├── index.html                 # Разметка виджета и поповеров
│       ├── styles.css                 # Стили и анимации
│       ├── skins.js                   # Векторные скины (Cloud CLI >_ и Antigravity Zero-G)
│       ├── sound.js                   # Web Audio синтезатор звуков
│       └── app.js                     # Логика состояний, клик-сквозь, UI и голос
├── install-and-run.bat                # Установка и запуск из исходников в 1 клик
├── install-plugin.bat                 # Установка плагина без Node.js (для portable ZIP)
├── start-pet.bat                      # Запуск через командную строку
├── start-pet.vbs                      # Тихий запуск без окна консоли
├── package.json
└── LICENSE
```

## Лицензия

[MIT](LICENSE)
