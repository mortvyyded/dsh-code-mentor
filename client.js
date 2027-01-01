window.__ModuleLoader__.load({
  id: 'dsh-code-mentor',
  factory: (require) => {
    'use strict';

    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useRef, useState } = React;

    const NS = 'code-mentor';
    const PANEL_ID = 'code-mentor';
    const API = '/api/code-mentor/summary';
    const RECENT_PAGE = 5;

    const DICT = {
      ru: {
        nav: 'Code Mentor',
        title: 'Code Mentor',
        subtitle: 'проверка кода · исправления · упрощение и ускорение',
        allProjects: 'Все проекты',
        refresh: 'Обновить',
        refreshing: 'Обновляем…',
        startAudit: 'Проверить код',
        nextStep: 'Следующий шаг',
        checkMe: 'Проверь знания',
        checkCode: 'Проверить код',
        explainAgain: 'Объяснить ещё раз',
        openCodeMentor: 'Открыть Code Mentor',
        loading: 'Загружаем прогресс…',
        errorTitle: 'Не удалось загрузить прогресс',
        errorText: 'Не получилось прочитать данные Code Mentor. Проверь, что папка code-mentor на месте, и попробуй ещё раз.',
        retry: 'Повторить',
        refreshError: 'Не удалось обновить данные. Показаны последние загруженные.',
        kpiSessions: 'Занятий',
        kpiSessionsNote: 'в истории',
        kpiMentor: 'Наставник',
        kpiMentorNote: 'средняя оценка разбора',
        kpiLearner: 'Понимание',
        kpiLearnerNote: 'по проверкам знаний',
        kpiDue: 'Пора повторить',
        kpiDueNone: 'пока нечего повторять',
        kpiDueOverdue: 'просрочено',
        chartTitle: 'Динамика баллов',
        chartSubtitle: 'Последние 7 разборов · баллы 0–10',
        legendMentor: 'Наставник',
        legendLearner: 'Понимание',
        chartEmpty: 'Пока нет оценок для графика.',
        chartHint: 'Наведи на точку, чтобы увидеть тему',
        dueTitle: 'Пора повторить',
        dueSubtitle: 'Темы, у которых подошла дата',
        dueEmpty: 'Просроченных повторений нет.',
        today: 'сегодня',
        overdue: 'просрочено',
        weakTitle: 'Слабые темы',
        weakSubtitle: 'Понимание ниже 7/10 по последней проверке',
        weakEmpty: 'Слабых тем нет.',
        recentTitle: 'Последние разборы',
        recentSubtitle: 'Свежие записи сверху',
        checksTitle: 'История проверок',
        checksSubtitle: 'Свежие проверки сверху',
        checksEmpty: 'Проверок кода пока нет.',
        openReport: 'Открыть отчёт',
        progressChecks: 'Проверки',
        progressLearning: 'Обучение',
        progressViewsLabel: 'Разделы истории',
        askChat: 'Спросить в чате',
        metricsLabel: 'Сводка',
        qualityTitle: 'Качество аудитов',
        qualitySubtitle: 'Средняя оценка без самооценок исполнителей',
        qualityAllProjects: 'Все проекты',
        qualityAllAuthors: 'Все авторы',
        qualityNoSelf: 'Без самооценок',
        qualityAuthor: 'Автор',
        qualityAuthorUnknown: 'Автор не указан',
        qualityChannel: 'Канал',
        qualityAllChannels: 'Все каналы',
        qualityModel: 'Модель',
        qualityAllModels: 'Все модели',
        qualitySource: 'Источник оценки',
        qualityAllSources: 'Все источники',
        qualitySourceSelf: 'Самооценки',
        qualitySourceHuman: 'Оценка пользователя',
        qualitySourceExternalAi: 'Оценка другого ИИ',
        qualitySourceUserEntered: 'Источник не уточнён',
        qualitySourceUnknown: 'Источник не указан',
        qualityNoRatings: 'Нет оценок',
        qualityNoAudits: 'Аудитов пока нет',
        qualityCounts: 'Оценок в выборке — {count} · аудитов — {audits}',
        qualityAuthorsTitle: 'По авторам',
        qualityRecentTitle: 'Последние аудиты · все источники оценок',
        qualityUnscored: 'без оценки: {count}',
        qualitySelfCount: 'самооценок: {count}',
        qualityShowSelf: 'Показать самооценки',
        qualityReset: 'Сбросить фильтры',
        qualitySourceNote: 'Самооценки исполнителей не входят в основное среднее.',
        qualityCompareNote: 'Сравнивать исполнителей стоит с оговоркой: у них могут различаться проекты, задачи и объём проверки.',
        qualitySourceUnknownNote: 'Официальный рейтинг не рассчитывается: источник оценки не указан.',
        qualityFilters: 'Фильтры',
        qualityActiveFilters: 'Активные условия: {filters}',
        qualityActiveProject: 'проект: {value}',
        qualityActiveAuthor: 'автор: {value}',
        qualityActiveChannel: 'канал: {value}',
        qualityActiveModel: 'модель: {value}',
        qualityActiveSource: 'источник: {value}',
        qualityLoading: 'Загружаю качество аудитов…',
        showAll: 'Показать все разборы',
        showAllCount: 'Показать все {count} разборов',
        showAllList: 'Показать все ({count})',
        collapse: 'Свернуть',
        unclearPrefix: 'неясно:',
        mentorByUser: 'твой',
        mentorBySelf: 'оценка ИИ',
        mentor: 'Наставник',
        learner: 'Понимание',
        kind_lesson: 'Урок',
        kind_quiz: 'Проверка',
        kind_review: 'Ревью',
        kind_code_review: 'Ревью кода',
        kind_explanation: 'Разбор',
        kind_audit: 'Аудит',
        kind_improvement: 'Улучшение',
        kind_unknown: 'Разбор',
        emptyTitle: 'Здесь появится история проверок кода',
        emptyText: 'Здесь сохраняются отчёты о проверке файлов. Результат проверки фрагмента доступен только в редакторе.',
        emptyProjectTitle: 'В этом проекте пока нет разборов',
        emptyProjectText: 'Выбери «Все проекты» или запусти первую проверку кода в этом проекте — тогда здесь появится история.',
        showAllProjects: 'Показать все проекты',
        readyTitle: 'Начать с готового запроса',
        qAudit: 'Проверь код в текущем проекте и найди ошибки',
        qImprove: 'Проверь последние изменения в текущем проекте',
        qExplain: 'Объясни, что делает src/main.py',
        openHint: 'Откроет вкладку «Проверка» с редактором. Файлы для аудита выбираются там же.',
        featChart: 'Динамика баллов',
        featChartNote: 'Оценка разбора и понимание',
        featWeak: 'Слабые темы',
        featWeakNote: 'Что понимается хуже 7/10',
        featDue: 'Очередь повторения',
        featDueNote: 'Что пора освежить',
        featHistory: 'История занятий',
        featHistoryNote: 'Ссылки на код и неясности',
        actionOpenFailed: 'Не удалось открыть Code Mentor.',
        actionFailed: 'Не удалось открыть Code Mentor и подставить промпт.',
        openManually: 'Открой workspace Code Mentor вручную в списке рабочих пространств.',
        copyPrompt: 'Скопировать промпт',
        copied: 'Промпт скопирован',
        copyFailed: 'Не удалось скопировать автоматически. Выдели текст промпта ниже и скопируй вручную.',
        copyHint: 'Скопируй промпт и вставь его в поле ввода в Code Mentor.',
        actionStartedTitle: 'Промпт для Code Mentor готов',
        actionStartedText: 'Code Mentor должен открыться, а промпт — появиться в поле ввода. Проверь его и отправь сам. Если переход не случился или поле не заполнилось (например, там уже был черновик), скопируй промпт и вставь его вручную.',
        dismiss: 'Закрыть',
        moreDue: 'ещё {count}',
        nextUnclearTitle: 'Объяснить заново: {topic}',
        nextDueTitle: 'Повторить: {topic}',
        nextRecentTitle: 'Проверить снова: {topic}',
        nextUnclearPrefix: 'После темы',
        nextUnclearSuffix: 'Объясню ещё раз проще, с примером и без вопросов-догадок; затем можно проверить понимание.',
        nextUnclearBody: '«{topic}» осталось непонятным: «{unclear}».',
        nextDueText: 'Тема из очереди повторения. Проверь, что осталось в памяти, и закрой пробелы.',
        nextRecentPrefix: 'Последний разбор в проекте',
        nextRecentSuffix: 'Проверь код по этой теме ещё раз: ошибки, исправления, упрощение или ускорение.',
        promptCheck: 'Code Mentor: проверь моё понимание темы «{topic}» (проект {project}). Задай 3–5 вопросов по коду, без подсказок, и оцени понимание по ответам.',
        promptClarify: 'Code Mentor: продолжаем тему «{topic}» (проект {project}). Осталось непонятным: «{unclear}». Объясни ещё раз проще, с примером и без вопросов-догадок; в конце коротко повтори главное.',
        promptAuditTopic: 'Code Mentor: проверь код по теме «{topic}» (проект {project}). Прочитай связанные файлы полностью, покажи карту покрытия, найди ошибки и предложи, что исправить, упростить или ускорить. Сначала отчёт, без правок.',
        promptStart: 'Code Mentor: проверь код текущего проекта. Прочитай нужные файлы полностью, покажи карту покрытия, найди ошибки и предложи, что исправить, упростить или ускорить. Сначала отчёт, без правок.',
        promptReadyAudit: 'Code Mentor: проверь код текущего проекта — найди ошибки и покажи, что исправить, упростить или ускорить. Прочитай файлы полностью и покажи карту покрытия. Сначала отчёт, без правок.',
        promptReadyImprove: 'Code Mentor: проверь последние изменения в текущем проекте: найди ошибки и предложи, что исправить, упростить или ускорить. Сначала отчёт и карта покрытия, правки — после согласования.',
        promptReadyExplain: 'Code Mentor: объясни, что делает src/main.py и как он связан с остальным кодом проекта. Формат: что делает → пошагово → ограничения → итог. Без вопросов-догадок.',
        projectUnknown: 'без проекта',
        tabsLabel: 'Разделы Code Mentor',
        tabCode: 'Проверка',
        tabProgress: 'История',
        editorTitle: 'Код',
        langLabel: 'Язык',
        langOther: 'Другой',
        openFile: 'Открыть файл',
        loadSample: 'Пример с ошибками',
        clear: 'Очистить',
        editorPlaceholder: 'Вставь код сюда или открой файл…',
        act_fix: 'Проверить и исправить',
        act_review: 'Только проверить',
        act_explain: 'Объяснить код',
        act_improve: 'Упростить и ускорить',
        modelNote: 'Модель и Reasoning Effort выбираются в блоке выше',
        modelSettingsTitle: 'Модель и Reasoning Effort',
        modelSettingsSource: 'Источник модели',
        modelSourceInherit: 'Наследовать настройки DSH',
        modelSourceCustom: 'Своя модель для фрагментов',
        modelSourceCustomProject: 'Своя модель для проекта',
        modelSourceOnce: 'Только для этой проверки',
        modelSourceOnceProject: 'Только для этого аудита',
        modelSettingsExpand: 'Настроить',
        modelSettingsCollapse: 'Свернуть',
        modelOnceTag: 'только для этой проверки',
        modelOnceTagProject: 'только для этого аудита',
        modelOnceHint: 'Выбор не сохраняется и действует до конца текущей проверки.',
        modelProvider: 'Провайдер',
        modelModel: 'Модель',
        modelEffort: 'Reasoning Effort',
        modelEffortDefault: 'По умолчанию провайдера',
        modelEffortUnsupported: 'Не поддерживается',
        modelEffortUnknown: 'Не определено',
        modelEffective: 'Фактически выбрано',
        modelDuringRun: 'Модель проверки: {model}',
        modelLoading: 'Загрузка списка моделей…',
        modelSaving: 'Сохранение…',
        modelSettingsLoadError: 'Не удалось загрузить настройки модели.',
        modelSettingsSaveError: 'Не удалось сохранить настройку модели.',
        modelCatalogEmpty: 'В DSH нет доступных моделей.',
        modelCatalogUnavailable: 'Каталог моделей DSH недоступен. Можно наследовать настройки DSH по умолчанию.',
        modelCatalogFailures: 'Не удалось получить модели провайдеров: {providers}.',
        modelOptionUnavailable: 'недоступно',
        modelNotReady: 'Модель для проверки недоступна. Выбери другую модель или наследуй настройки DSH.',
        modelInheritedTag: 'из DSH',
        modelSavedTag: 'настройка Code Mentor',
        modelIssueDshMissing: 'В DSH не выбрана модель по умолчанию. Выбери модель в DSH или укажи свою для Code Mentor.',
        modelIssuePreferenceMissing: 'Для этой области нет сохранённой модели. Выбери модель или наследуй настройки DSH.',
        modelIssueCatalog: 'Каталог моделей DSH недоступен. Повтори попытку позже или наследуй настройки DSH.',
        modelIssueProvider: 'Сохранённый провайдер больше недоступен в DSH. Выбери другого или наследуй настройки DSH.',
        modelIssueModel: 'Сохранённая модель больше недоступна в DSH. Выбери другую или наследуй настройки DSH.',
        modelIssueEffortUnsupported: 'Модель не поддерживает Reasoning Effort. Сбрось параметр или выбери другую модель.',
        modelIssueEffort: 'Сохранённый Reasoning Effort больше недоступен. Выбери другой или сбрось параметр.',
        modelIssueService: 'Сервис моделей DSH недоступен. Повтори попытку позже.',
        modelIssueGeneric: 'Не удалось применить настройки модели. Повтори попытку или наследуй настройки DSH.',
        modelSelectionChanged: 'Настройки модели изменились до запуска. Проверь выбранную модель и повтори.',
        modelScopeNote: 'Область: {scope}',
        modelScopeFragments: 'фрагменты кода',
        modelScopeProject: 'проект',
        modelRefresh: 'Обновить список моделей',
        modelSettingsSavedHint: 'Настройка хранится локально и применяется только к Code Mentor.',
        modelSourceInvalid: 'Сохранённая настройка повреждена',
        modelPreferenceInvalid: 'Сохранённая настройка модели повреждена. Выбери модель заново или сбрось её до наследования DSH.',
        modelResetPreference: 'Сбросить настройку',
        workbenchHint: 'Сначала просмотри изменения. Правки применяются только в редакторе.',
        aiEmptyFix: 'Модель вернула пустое исправление. Код в редакторе не изменён.',
        chatFallback: 'Открыть Code Mentor в чате',
        resultTitle: 'Результат ИИ',
        thinking: 'ИИ анализирует код…',
        resultReady: 'Ответ готов.',
        thinkingNote: 'Обычно это занимает несколько секунд. Можно остановить.',
        stop: 'Остановить',
        stopped: 'Генерация остановлена.',
        retryAction: 'Повторить',
        close: 'Закрыть',
        noCodeBlock: 'Не удалось разобрать исправленный код в ответе модели. Ниже — её объяснение; попробуй повторить запрос.',
        noChanges: 'Ошибок не найдено — код не изменён.',
        changesFound: 'Изменений: {count}',
        accept: 'Принять',
        reject: 'Отклонить',
        acceptAll: 'Принять всё',
        rejectAll: 'Отклонить всё',
        applySelected: 'Применить выбранное',
        acceptedCount: 'Принято {accepted} из {total}',
        linesLabel: 'Строки {from}–{to}',
        showFixedCode: 'Показать итоговый код',
        copyCode: 'Копировать код',
        copiedCode: 'Код скопирован',
        copyFailedShort: 'Не удалось скопировать.',
        applyDone: 'Исправление применено к редактору.',
        revertOriginal: 'Вернуть исходный код',
        reverted: 'Исходный код возвращён.',
        aiErrorDefault: 'Не удалось получить ответ модели. Попробуй ещё раз.',
        aiAuthError: 'Сессия DSH не подтверждена — перезагрузи страницу.',
        aiIncomplete: 'Ответ модели оборвался без подтверждения завершения. Повтори запрос.',
        aiFormatUnclear: 'Не удалось надёжно разобрать ответ модели: маркеры неоднозначны или отсутствуют. Показано только объяснение, правки не применены.',
        emptyCodeError: 'Сначала вставь код в редактор.',
        tooLargeFile: 'Файл больше 80 000 символов — разбей его на части.',
        fileReadError: 'Не удалось прочитать файл.',
        insertBefore: 'Вставить перед строкой {n}',
        disclaimer: 'ИИ может ошибаться. Проверь правки и запусти тесты.',
        staleResult: 'Код изменился после запроса. Повтори проверку, чтобы применить правки.',
        modeLabel: 'Режим работы',
        modeCode: 'Проверка фрагмента',
        modeProject: 'Проверка файлов',
        modeHintCode: 'Вставь код или открой файл для проверки.',
        modeHintProject: 'Проект останется без изменений.',
        auditTitle: 'Новый аудит',
        historyAll: 'Все проекты',
        historyCurrent: 'Только этот проект',
        historyNoMatches: 'В этом проекте пока нет отчётов.',
        differentProject: 'Отчёт относится к «{report}». В форме выбран «{form}». Оценка и копия относятся к открытому отчёту.',
        expandReading: 'Развернуть отчёт',
        closeReading: 'Вернуться к форме',
        scanDetails: 'Ограничения сканирования · {count}',
        editorLanguage: 'Язык',
        ordinaryAverage: 'В среднем без самооценок',
        historyScopeLabel: 'История · {project}',
        nameCollision: 'Есть одноимённые проекты. По названию «{project}» нельзя определить папку отчёта. Открой «Все проекты» и сверь документ перед оценкой.',
        auditProject: 'Проект',
        auditPathLabel: 'Папка проекта',
        auditPathPlaceholder: 'Например, C:\\Projects\\MyApp',
        auditAddPath: 'Добавить папку',
        auditPathInvalid: 'Укажи полный путь к папке, например C:\\Projects\\MyApp.',
        auditProjectMissing: '{name} — папка не найдена',
        auditProjectsLoading: 'Загружаем проекты…',
        auditProjectsError: 'Не удалось загрузить список проектов.',
        auditNoProjects: 'Пока нет доступных проектов: добавь путь к папке ниже или обнови список.',
        auditFilesTitle: 'Файлы для проверки',
        auditFilesHint: 'Отметь файлы для отправки.',
        auditFilesLoading: 'Читаем файлы проекта…',
        auditFilesError: 'Не удалось прочитать файлы проекта.',
        auditFilesEmpty: 'В проекте нет подходящих исходных файлов.',
        auditFilesSearch: 'Поиск по пути…',
        auditSelectHint: 'Клик — выбрать или снять файл, Shift+клик — выбрать диапазон. Работают только видимые файлы.',
        auditClearHint: 'Снимает все отметки, включая скрытые, и сбрасывает начало диапазона.',
        auditColFile: 'Файл',
        auditColSize: 'Строки · символы',
        auditRangePartial: 'Добавлено файлов: {added}; не поместилось в лимит: {blocked}.',
        auditRangeStopped: 'Диапазон остановлен на файле «{path}»: он не помещается в лимит. Добавлено файлов: {added}.',
        auditSelectAllPartial: 'Выбрано {selected} из {total} видимых — остальные не помещаются в лимит.',
        auditFilesNothingFound: 'Файлы не найдены.',
        auditRootGroup: 'корень',
        auditSelectAll: 'Выбрать всё',
        auditClearSelection: 'Снять выбор',
        auditSelected: 'Выбрано {selected} из {total} · {chars} из {limit} символов',
        auditLimit: 'До {batches} пакетов',
        auditCharsNote: 'Символы считаются с нумерацией строк и заголовками пакетов — так же, как файлы уходят модели.',
        auditLimitExceeded: 'Выбрано больше лимита — сними часть файлов.',
        auditSelectExceeds: 'Файл не помещается в лимит вместе с уже выбранными.',
        auditSelectAllExceeds: 'Все файлы не помещаются в лимит — выбирай папками или по одному.',
        auditHiddenSelected: 'Скрыто фильтром: {count} — не войдут в запрос',
        auditSkippedDirs: 'Каталоги вне списка сканирования не проверялись: {dirs}.',
        auditContextTooSmall: 'Окно выбранной модели слишком маленькое для полного аудита — выбери модель с большим контекстом.',
        auditPayloadTooLarge: 'Запрос больше 512 КБ — выбери меньше файлов.',
        auditIncomplete: 'Поток завершился без подтверждения сервера. Отчёт не сохранён — запусти аудит заново.',
        auditGroupExceeds: 'Папка «{dir}» не помещается в лимит вместе с уже выбранными файлами.',
        auditGroupPartial: 'Папка «{dir}»: добавлено файлов — {added}; не поместилось в лимит — {blocked}.',
        auditFileMeta: '{lines} строк · {chars} симв.',
        auditTruncated: 'Список файлов ограничен — часть файлов не показана.',
        auditScanLimit: 'Лимит сканера: {files} файлов, {chars} символов.',
        auditSkippedLarge: 'Крупные файлы (>400 КБ) не включены: {count}.',
        auditQuestion: 'Что проверить? (необязательно)',
        auditQuestionPlaceholder: 'Например: синхронизация почты, обработка ошибок, безопасность…',
        auditRun: 'Запустить аудит',
        auditRunning: 'Аудит идёт…',
        auditPreparing: 'Готовим файлы: пакетов — {batches}…',
        auditBatch: 'Пакет {index} из {total}',
        auditRetry: 'Повтор пакета {index} из {total} · попытка {attempt} из {maxAttempts}…',
        auditFilesInBatch: 'Файлы пакета: {files}',
        auditReportPhase: 'Объединяем результаты пакетов…',
    auditReportSingle: 'Модель анализирует файлы и пишет отчёт…',
    auditVerifyLabel: 'Перепроверить серьёзные находки',
    auditVerifyCost: 'До 3 дополнительных запросов к выбранной модели; ей могут уйти дополнительные фрагменты уже выбранных файлов.',
    auditVerifyHint: 'Без этого режима выполняется только программная сверка ссылок и цитат. Непроверенные серьёзные находки останутся в разделе «Требуется проверка».',
    auditPreliminary: 'Предварительный поток до сверки. Итоговые статусы появятся после завершения проверки.',
    auditVerifyLinks: 'Сверка ссылок и цитат…',
    auditVerifyReview: 'Перепроверка · группа {group} из {groups}…',
    auditVerifySkipped: 'Дополнительная перепроверка не выполнялась.',
    auditVerifyReasonNotEnabled: 'перепроверка не включена',
    auditVerifyReasonNoCandidates: 'кандидатов для перепроверки нет',
    auditVerifyReasonNoValid: 'нет кандидатов с действительными ссылками',
    auditVerifyReasonExtraction: 'не удалось извлечь структурированные кандидаты',
    auditVerifyReasonStopped: 'остановлено пользователем',
    auditVerifyReasonAttemptLimit: 'исчерпан лимит в 3 попытки',
    auditVerifyReasonBudget: 'не хватило места в контексте',
    auditVerifyReasonFailed: 'запрос перепроверки завершился ошибкой',
    auditVerifyReasonPartial: 'ответ перепроверки разобран частично',
    auditVerifyDone: 'Перепроверка завершена.',
    auditEvidenceTitle: 'Проверка доказательств',
    auditEvidenceOld: 'Проверка доказательств не проводилась. Ниже — полный оригинальный отчёт.',
    auditEvidenceInvalid: 'Сохранённая проверка доказательств повреждена и скрыта. Показан только безопасный текст отчёта.',
    auditEvidenceCardError: 'Не удалось показать эту карточку гипотезы; остальные данные сохранены.',
    auditEvidenceCoverage: 'Файлов: запланировано {planned}, передано {sent}, обработано {processed}. Секций: передано {sentSections}, обработано {processedSections}.',
    auditEvidenceHypotheses: 'Уникальных гипотез: {unique} · объединено дублей: {duplicates}',
    auditEvidenceVerified: 'Проверено серьёзных гипотез: {verified}',
    auditEvidenceSevere: 'Серьёзных гипотез: {totalSevere} · подтверждено: {severe}. Всего подтверждено: {verified}.',
    auditEvidencePartial: 'Перепроверка неполная: {reason}.',
    auditEvidenceRequested: 'Запрошенные ссылки (не подтверждены снимком):',
    auditEvidenceReasonReviewNotRun: 'отдельный проверяющий проход не выполнялся',
    auditEvidenceReasonMinor: 'локальное замечание вне обязательной перепроверки',
    auditEvidenceReasonMissingContext: 'не хватает контекста',
    auditEvidenceReasonBudget: 'не поместилось в лимит контекста',
    auditEvidenceReasonLimit: 'исчерпан лимит попыток',
    auditEvidenceReasonStopped: 'перепроверка остановлена',
    auditEvidenceReasonFailed: 'проверяющий запрос завершился ошибкой',
    auditEvidenceReasonNotAttempted: 'группа не отправлялась на проверку',
    auditEvidenceReasonNeedsCheck: 'требуется дополнительная проверка',
    auditEvidenceReasonConflicting: 'конфликтующие решения проверки',
    auditEvidenceReasonInvalidDecision: 'недопустимое решение проверки',
    auditEvidenceReasonClaimChanged: 'проверка изменила исходный тезис',
    auditEvidenceReasonRefuteProof: 'опровержение без проверяемых ссылок',
    auditEvidenceReasonRefuteInvalid: 'ссылки опровержения не сверены с переданным текстом',
    auditEvidenceReasonConfirmReason: 'подтверждение без обоснования',
    auditEvidenceReasonConfirmWeakReason: 'обоснование не связано с тезисом или опорными строками',
    auditEvidenceReasonConfirmUnresolvedMissing: 'в тезисе остался неустранённый пробел в данных',
    auditEvidenceReasonRefuteWeakReason: 'контропора не связана с тезисом или опорными строками',
    auditEvidenceReasonRefuteUnresolvedMissing: 'в тезисе остался неустранённый пробел в данных',
    auditEvidenceReasonConfirmChain: 'в тезисе не заполнены условие, действие или последствие',
    auditEvidenceReasonConfirmGrounding: 'по указанным строкам не удалось доказать вывод модели',
    auditEvidenceReasonConfirmInvalid: 'ссылки подтверждения не сверены с переданным текстом',
    auditEvidenceReasonNotEnabled: 'дополнительная перепроверка не включена',
    auditEvidenceReasonReviewConfirmed: 'подтверждено проверкой',
    auditEvidenceReasonReviewRefuted: 'опровергнуто проверкой',
    auditEvidenceReasonReviewMissing: 'ответ проверки не содержит решения по этому тезису',
    auditEvidenceNoneConfirmed: 'Подтверждённых серьёзных находок пока нет; есть гипотезы, требующие проверки или контекста.',
    auditReviewRejected: 'часть выводов модели не прошла проверку доказательств',
    auditReviewIncomplete: 'не все решения удалось проверить',
    checkCount: 'Проверок',
    checkAvg: 'Средний балл',
    checkLatest: 'Последняя оценка',
    checkUnrated: 'Без оценки',
    checkScored: 'С оценкой · {count}',
    checkScope: 'Из всех проверок',
    checkSelf: 'Включая самооценки',
    checkScores: 'Оценки проверок',
    studyHint: 'Пока нет занятий. Оценки проверок видны в разделе «Проверки».',
    auditEvidenceQuestions: 'Неподтверждённые проблемы',
    auditEvidenceMain: 'Подтверждено по коду и воспроизведено',
    auditEvidenceCollapsed: 'Опровергнуто, ошибки ссылок, дубли и предложения',
    auditEvidenceAttempts: 'Запросов: {attempts} · ответов по гипотезам: {answered} · принято решений: {processed} · отклонено: {rejected} · без ответа: {remaining} · вход: {chars} симв. · время: {seconds} с',
    auditEvidenceTokens: 'Токены провайдера: {tokens}',
    auditEvidenceBuilt: 'Источник проверки: {mode}',
    auditEvidenceEmpty: 'Структурированных кандидатов в ответе не найдено. Это не означает, что ошибок нет.',
    auditEvidenceEmptyList: 'Модель вернула пустой список кандидатов: серьёзных гипотез не заявлено. Это не означает, что ошибок нет.',
    auditEvidenceMissingBlock: 'Модель не передала структурированный блок критических и серьёзных гипотез. Автоматическая проверка цитат для них не выполнялась; это не означает, что ошибок нет.',
    auditEvidenceParseBroken: 'Структурированные кандидаты разобраны не полностью; это не означает, что ошибок нет.',
    auditEvidenceNoStructured: 'Структурированных кандидатов нет. Это не означает, что ошибок нет.',
    auditEvidenceQuestionsEmpty: 'Гипотез, требующих проверки или недостающего контекста, нет.',
    auditEvidenceCollapsedEmpty: 'Опровергнутых гипотез, ошибок ссылок и предложений нет.',
    auditEvidenceHidden: 'Фрагмент скрыт как потенциальный секрет.',
    auditEvidenceTruncated: 'Сохранённая цитата обрезана.',
    auditEvidenceActual: 'Фактическая строка',
    auditEvidenceOffered: 'Переданная цитата',
    auditEvidenceProblem: 'Замечание к ссылке',
    auditEvidenceReviewerComment: 'Комментарий проверки',
    auditEvidenceSeverityCritical: 'Критично',
    auditEvidenceSeverityMajor: 'Серьёзно',
    auditEvidenceSeverityMinor: 'Незначительно',
    auditEvidenceSeveritySuggestion: 'Предложение',
    auditEvidenceParseError: 'Служебный блок кандидатов повреждён; проверенная часть показана, исходный ответ не считается пустым списком находок.',
    auditEvidenceReasons: 'Причины и ограничения',
    auditEvidenceLocation: 'Файл',
    auditEvidenceCondition: 'Условие',
    auditEvidenceAction: 'Действие',
    auditEvidenceEffect: 'Последствие',
    auditEvidenceCheck: 'Проверка',
    auditEvidenceFix: 'Исправление',
    auditEvidenceMissing: 'Нужно',
    auditEvidenceReason: 'Основание',
    auditEvidenceRefs: 'Опора',
    auditEvidenceBatch: ' · пакет {batch}',
    auditEvidenceNoFix: 'Исправление не предлагается: статус не подтверждён.',
    auditEvidenceDuplicateNote: 'Объединённые дубли: {count}',
    auditEvidenceStatusVerifiedCode: 'Подтверждено по коду',
    auditEvidenceStatusReproduced: 'Воспроизведено',
    auditEvidenceStatusNeedsCheck: 'Требуется проверка',
    auditEvidenceStatusMissingContext: 'Недостаточно данных',
    auditEvidenceStatusRefuted: 'Опровергнуто',
    auditEvidenceStatusInvalid: 'Ошибка ссылки или цитаты',
    auditEvidenceStatusSuggestion: 'Предложение',
    auditEvidenceReviewMode: 'повторный анализ той же модели',
    auditEvidenceProgrammaticMode: 'программная сверка ссылок',
        auditReportTitle: 'Отчёт аудита',
        auditDone: 'Отчёт готов.',
        auditStopped: 'Аудит остановлен. Отчёт не сохранён.',
        auditError: 'Не удалось выполнить аудит. Попробуй ещё раз.',
        auditNeedProject: 'Выбери проект.',
        auditNeedFiles: 'Отметь хотя бы один файл.',
        auditDisclaimer: 'ИИ может ошибаться. Отчёт не заменяет тесты и проверку человеком.',
        auditCopy: 'Копировать отчёт',
        auditCopied: 'Отчёт скопирован',
        auditStale: 'Параметры следующего аудита изменились.',
        auditSaved: 'Отчёт сохранён: {path}.',
        auditSavedScore: 'Запись добавлена в историю разборов.',
        auditSaveError: 'Отчёт готов, но сохранить его в историю не удалось: {message}',
        auditSelectFile: 'Выбрать файл {path}',
        auditRunAgain: 'Запустить заново',
        auditHistoryHint: 'Выбери отчёт для чтения. Набор файлов в форме сохранится.',
        auditHistoryEmpty: 'Сохранённых аудитов пока нет.',
        auditHistoryLoading: 'Загружаю историю аудитов…',
        auditBlocked: 'История доступна только для чтения. Обнаружен конфликт восстановления. Сохраните копию отчётов, оценок и журнала, проверьте её и обновите историю.',
        auditCorrupt: 'Журнал повреждён. Доступно только чтение. Сохраните копию отчётов, оценок и журнала, проверьте её перед восстановлением и обновите историю.',
        auditDeferred: 'Сохранение или очистка ещё не завершены. Обновите историю.',
        auditHistoryError: 'Не удалось загрузить историю аудитов.',
        auditHistoryDelete: 'Удалить аудит',
        auditHistoryDeleteConfirm: 'Удалить отчёт и его оценку из истории?',
        auditHistoryDeleteYes: 'Удалить',
        auditHistoryDeleteNo: 'Отмена',
        auditHistoryDeleted: 'Аудит удалён.',
        auditHistoryDeleteError: 'Не удалось удалить аудит.',
        auditOpenError: 'Не удалось открыть отчёт.',
        auditHistoryNoScore: 'Без оценки',
        auditRateLabel: 'Оценка наставника',
        auditRateHint: 'От 0 до 10. Оценка появится в «Истории». Уточнение источника не заменяет отдельную самооценку.',
        auditRatePlaceholder: '0–10',
        auditRateSave: 'Сохранить оценку',
        auditRateSaving: 'Сохраняю оценку…',
        auditRateSaved: 'Оценка сохранена.',
        auditRateInvalid: 'Введи число от 0 до 10.',
        auditRateError: 'Не удалось сохранить оценку.',
        auditRateSourceLabel: 'Кто оценил',
        auditRateSourceMine: 'Моя оценка',
        auditRateSourceExternal: 'Оценка другого ИИ',
        auditRateSourceLegacy: 'Источник не уточнён (как было)',
        auditRateSourceUnknown: 'Источник не указан (как было)',
        auditRateReviewer: 'Имя ревьюера (необязательно)',
        auditRateReviewerPlaceholder: 'например, reviewer-name',
        auditRateReviewerInvalid: 'Имя ревьюера должно быть коротким (до 80 символов).',
        auditRateSelfKept: 'Самооценка {score}/10 сохранена отдельно и не входит в основное среднее.',
        auditClarifyAction: 'Уточнить автора и источник оценки',
        auditClarifyTitle: 'Уточнение атрибуции',
        auditClarifyHint: 'Изменения сохраняются только по кнопке «Сохранить уточнение». Балл, дата и отчёт не меняются; исправление источника не заменяет отдельную самооценку.',
        auditClarifyAuthor: 'Исполнитель',
        auditClarifyAuthorPlaceholder: 'deepseek, codex, claude, gemini или другой идентификатор',
        auditClarifyChannel: 'Канал',
        auditClarifyProvider: 'Провайдер (необязательно)',
        auditClarifyModel: 'Модель (необязательно)',
        auditClarifySource: 'Источник оценки',
        auditClarifySave: 'Сохранить уточнение',
        auditClarifySaving: 'Сохраняю уточнение…',
        auditClarifyCancel: 'Отмена',
        auditClarifySaved: 'Уточнение сохранено.',
    auditClarifyError: 'Не удалось сохранить уточнение.',
    auditClarifySelfConflict: 'У отчёта уже есть отдельная самооценка. Нельзя заменить её переклассификацией другой оценки.',
        auditClarifyNoChanges: 'Нет изменений для сохранения.',
        auditClarifyChanges: 'Будет изменено:',
        auditClarifyNone: 'не указано',
        auditClarifyNoScoreSource: 'Источник оценки можно уточнить после того, как оценка поставлена.',
        auditClarifyAuthorInvalid: 'Укажи идентификатор исполнителя: до 40 букв, цифр, точки, дефиса или подчёркивания.',
        auditWhoChecked: 'Проверял',
        auditWhoRated: 'Оценил',
        auditMetaChannel: 'Канал',
        auditMetaModel: 'Модель',
        auditMetaVersion: 'Версия',
        auditMetaAuthorship: 'Источник атрибуции',
        auditMetaReviewer: 'Внешний ревьюер',
        auditAuthorshipRuntime: 'из запуска',
        auditAuthorshipManual: 'указано вручную',
        auditAuthorshipUnknown: 'неизвестно',
        auditExecutorUnknown: 'Автор не указан',
        auditExecutorOther: 'Другой исполнитель',
        auditExecutorDeepseek: 'DeepSeek',
        auditExecutorCodex: 'Codex',
        auditExecutorClaude: 'Claude',
        auditExecutorGemini: 'Gemini',
        auditChannelPlugin: 'Плагин Code Mentor',
        auditChannelDshChat: 'Чат DSH',
        auditChannelExternal: 'Внешняя проверка',
        auditChannelUnknown: 'Канал не указан',
        ratingSourceHuman: 'Оценка пользователя',
        ratingSourceExternalAi: 'Оценка другого ИИ',
        ratingSourceUserEntered: 'Источник не уточнён',
        ratingSourceSelf: 'Самооценка',
        ratingSourceUnknown: 'Источник не указан',
        auditCoverageSummary: 'Ранее проверено {audited} из {total} · осталось {remaining}',
        auditCoverageChanged: 'изменено после аудита: {count}',
        auditCoverageUnavailable: 'Карта покрытия недоступна: состояние проверки файлов неизвестно — файлы не отмечены как новые или проверенные.',
        auditCoverageUnavailableConflict: 'Карта покрытия недоступна: восстановление данных не завершено из-за конфликта. Проверьте причину и повторите проверку.',
        auditCoverageUnavailableRead: 'Карта покрытия недоступна: не удалось прочитать сохранённые отчёты или карту покрытия.',
        auditStatusNew: 'Не проверен',
        auditStatusAudited: 'Проверен',
        auditStatusChanged: 'Изменён',
        auditStatusUnknown: 'Состояние неизвестно',
        auditFileAuditedAt: 'Последний аудит: {date}',
        auditFilterAll: 'Все · {count}',
        auditFilterRemaining: 'Осталось · {count}',
        auditFilterChanged: 'Изменённые · {count}',
        auditFilterAudited: 'Проверенные · {count}',
        auditSelectAllHint: 'Выбирает файлы, видимые в текущем фильтре и поиске.',
        auditGroupCount: '{dir} · {selected} из {total}',
        auditLimitBlocked: 'Не поместились в лимит: {count} файлов · {chars} символов',
        auditLimitBlockedOne: 'Не поместился в лимит: {count} файл · {chars} символов',
        auditLimitBlockedFew: 'Не поместились в лимит: {count} файла · {chars} символов',
        auditLimitBlockedMany: 'Не поместились в лимит: {count} файлов · {chars} символов',
        auditGroupPartialOne: 'Папка «{dir}»: добавлено файлов — {added}; не поместился в лимит {count} файл.',
        auditGroupPartialFew: 'Папка «{dir}»: добавлено файлов — {added}; не поместилось в лимит {count} файла.',
        auditGroupPartialMany: 'Папка «{dir}»: добавлено файлов — {added}; не поместилось в лимит {count} файлов.',
        auditRangeBlockedOne: 'В лимит не поместился {count} файл.',
        auditRangeBlockedFew: 'В лимит не поместилось {count} файла.',
        auditRangeBlockedMany: 'В лимит не поместилось {count} файлов.',
        auditEmptyMerged: 'Выбранные фрагменты дают пустой код: редактор не изменён, применить или скопировать такой результат нельзя.',
        auditDepthLimited: 'Глубина сканирования ограничена ({limit}): каталоги глубже не проверялись — {dirs}.',
        auditReadErrors: 'Каталоги с ошибкой чтения: {count} · {paths}.',
        auditSkippedUnreadable: 'Не удалось прочитать файлы: {count} · {paths}.',
        auditSkippedUnreadableCount: 'Не удалось прочитать файлы: {count}.',
        auditSkippedBinary: 'Бинарные файлы не включены: {count}.',
        auditSkippedEmpty: 'Пустые файлы не включены: {count}.',
        auditScanExplanation: 'Для списка и покрытия плагин локально читает подходящие файлы. Модели передаются задание и только выбранные файлы, видимые с текущими фильтрами.',
        auditSuccessRemaining: 'Отправленные файлы сняты. Вне фильтра осталось отмечено: {count} — они не входили в запрос.',
        auditStoppedUnknown: 'Аудит остановлен. Если запись уже началась, проверьте историю: отчёт мог сохраниться.',
        auditConnectionLost: 'Связь прервана. Проверьте историю: отчёт мог сохраниться.',
        auditHistoryRefresh: 'Обновить историю',
        auditDeleteCoverageWarn: 'Отчёт удалён, но карту покрытия очистить не удалось.',
        auditDeleteDashboardWarn: 'Отчёт удалён, но дашборд обновить не удалось: {message}',
        auditDeleteDashboardWarnGeneric: 'Отчёт удалён, но дашборд обновить не удалось.',
        auditDeleteCleanupPending: 'Отчёт удалён, но временные файлы ещё не удалены. Повторите очистку.',
        auditRetryCleanup: 'Повторить очистку',
        auditCleanupRetried: 'Очистка временных файлов завершена.',
        auditCleanupRetryError: 'Не удалось завершить очистку. Проверьте историю и повторите.',
        auditCoverageRefresh: 'Обновить покрытие',
        auditPartialTitle: 'Частичный результат · итоговый отчёт не сформирован',
        auditPartialNote: 'Промежуточные ответы показаны ниже. В историю и карту покрытия они не записаны, отметки файлов сохранены.',
        auditPartialBatch: 'Пакет {index} из {total}',
        auditPartialFailed: 'Остановлено на пакете {index} из {total}',
        auditPartialCopyAll: 'Скопировать все ответы',
        auditPartialCopied: 'Ответы скопированы',
        auditReportFiles: 'Передано файлов: {count}',
        auditReportFindings: 'К находкам',
        auditReportRate: 'Оценить',
        auditReportMetaFiles: 'Файлов в проверке: {count}',
        auditReportNoFindings: 'Раздел находок не найден — показан полный отчёт.',
        auditReportFull: 'Полный документ',
        auditReportCoverage: 'Карта покрытия',
        auditUnclearCodePrefix: 'Что осталось проверить:',
        auditLinkNotFound: 'Не удалось открыть отчёт из истории.',
        nextLimitationsTitle: 'Проверить ограничения: {topic}',
        nextLimitationsText: 'После темы «{topic}» остались непроверенные вопросы: «{unclear}». Это ограничения аудита кода, а не пробел в обучении.',
        nextAuditTitle: 'Продолжить аудит: {topic}',
        nextAuditOpenReport: 'Открыть отчёт',
        nextAuditContinue: 'Продолжить аудит',
        nextAuditHistory: 'Открыть историю проекта',
        kpiMentorScored: '{scored} из {total} разборов · включая самооценки',
        noScoreShort: 'Без оценки',
        auditConfirmTitle: 'Удалить отчёт',
        auditConfirmUnlinked: 'Связь с оценкой не установлена. Оценки останутся в истории.',
        auditConfirmAmbiguous: 'Найдено несколько подходящих записей оценки — удаление отчёта их не затронет.',
        auditConfirmWithScore: 'Удалить отчёт и оценку {score}/10?',
        auditConfirmNoScore: 'Удалить отчёт без оценки?',
        auditVerifiedByContent: 'по содержимому',
        auditVerifiedByDate: 'по дате',
        auditSavedSource: 'Сохранённый отчёт',
        auditNewSource: 'Новый отчёт',
        auditGoToReport: 'К отчёту',
        auditPartialMemo: 'Ответ по пакету {index} из {total}: {files}',
        auditPartialCopy: 'Копировать ответ',
        auditHistoryDeleteConfirmTitle: 'Подтверждение удаления',
        auditLinkAmbiguous: 'Связь отчёта с оценками неоднозначна — открыта история проекта, выберите отчёт вручную.',
        auditLinkConflict: 'Связь отчёта с оценками конфликтует — открыта история проекта, выберите отчёт вручную.',
        auditLinkMissing: 'Отчёт не найден в истории проекта — открыта история, обновите список.',
        auditConfirmConflict: 'Связь отчёта с оценками конфликтует. Спорные оценки останутся в истории.',
        auditDisputedPreserved: 'Спорные оценки сохранены в истории.',
        auditVersionChanged: 'Отчёт или история изменились. Список обновлён — подтвердите действие заново.',
        auditDocumentNotReady: 'Отчёт готов, но запись ещё не подтверждена. Обновите историю.',
        auditWarningFinalizePending: 'Отчёт сохранён, но запись в историю ещё не подтверждена. Обновите историю.',
        auditWarningCleanupPending: 'Отчёт сохранён, но временные файлы ещё не удалены. Повторите обновление истории.',
        auditWarningDashboard: 'Отчёт сохранён, но дашборд обновить не удалось. Пересоберите дашборд.',
        auditWarningCoverage: 'Отчёт сохранён, но карту проверенных файлов обновить не удалось. Обновите покрытие.',
        auditWarningSave: 'Отчёт готов, но сохранить его в историю не удалось. Повторите попытку.',
        auditWarningOther: 'Есть незавершённые шаги сохранения — обновите историю или повторите операцию.',
        auditDashboardWarning: 'Отчёт сохранён, но дашборд обновить не удалось: {message}',
        auditDashboardRebuilt: 'Дашборд обновлён.',
        auditRebuildDashboard: 'Пересобрать дашборд',
        auditDashboardRebuildError: 'Не удалось пересобрать дашборд.',
        auditCoverageCorrupt: 'Файл покрытия повреждён — карта недоступна.',
        auditCoverageRecovered: 'Карта покрытия восстановлена после сбоя.',
        auditGroupStateAll: 'выбрана вся папка',
        auditGroupStatePartial: 'выбрана часть папки',
        auditGroupStateNone: 'ничего не выбрано',
        auditLinkNone: 'Связь с оценкой не установлена',
        auditLinkAmbiguousShort: 'Связь неоднозначна',
        auditLinkConflictShort: 'Конфликт связи',
        auditStorageBusy: 'Хранилище занято или восстанавливается — повторите попытку позже.',
        auditReportFileRanges: '{path} · строки {ranges}',
      },
      en: {
        nav: 'Code Mentor',
        title: 'Code Mentor',
        subtitle: 'code checks · fixes · simplification and speed',
        allProjects: 'All projects',
        refresh: 'Refresh',
        refreshing: 'Refreshing…',
        startAudit: 'Check code',
        nextStep: 'Next step',
        checkMe: 'Check knowledge',
        checkCode: 'Check code',
        explainAgain: 'Explain again',
        openCodeMentor: 'Open Code Mentor',
        loading: 'Loading progress…',
        errorTitle: 'Could not load progress',
        errorText: 'Could not read Code Mentor data. Check that the code-mentor folder exists and try again.',
        retry: 'Retry',
        refreshError: 'Could not refresh the data. Showing the last loaded state.',
        kpiSessions: 'Learning sessions',
        kpiSessionsNote: 'in history',
        kpiMentor: 'Mentor',
        kpiMentorNote: 'average review score',
        kpiLearner: 'Understanding',
        kpiLearnerNote: 'from knowledge checks',
        kpiDue: 'Due for review',
        kpiDueNone: 'nothing to review yet',
        kpiDueOverdue: 'overdue',
        chartTitle: 'Score history',
        chartSubtitle: 'Last 7 reviews · scores 0–10',
        legendMentor: 'Mentor',
        legendLearner: 'Understanding',
        chartEmpty: 'No scores to chart yet.',
        chartHint: 'Hover over a point to see the topic',
        dueTitle: 'Due for review',
        dueSubtitle: 'Topics whose review date has arrived',
        dueEmpty: 'No overdue reviews.',
        today: 'today',
        overdue: 'overdue',
        weakTitle: 'Weak topics',
        weakSubtitle: 'Understanding below 7/10 on the latest check',
        weakEmpty: 'No weak topics.',
        recentTitle: 'Recent reviews',
        recentSubtitle: 'Newest first',
        checksTitle: 'Check history',
        checksSubtitle: 'Newest checks first',
        checksEmpty: 'No code checks yet.',
        openReport: 'Open report',
        progressChecks: 'Checks',
        progressLearning: 'Learning',
        progressViewsLabel: 'History sections',
        askChat: 'Ask in chat',
        metricsLabel: 'Summary',
        qualityTitle: 'Audit quality',
        qualitySubtitle: 'Average score without executor self-ratings',
        qualityAllProjects: 'All projects',
        qualityAllAuthors: 'All authors',
        qualityNoSelf: 'No self-ratings',
        qualityAuthor: 'Author',
        qualityAuthorUnknown: 'Author not specified',
        qualityChannel: 'Channel',
        qualityAllChannels: 'All channels',
        qualityModel: 'Model',
        qualityAllModels: 'All models',
        qualitySource: 'Score source',
        qualityAllSources: 'All sources',
        qualitySourceSelf: 'Self-ratings',
        qualitySourceHuman: 'User rating',
        qualitySourceExternalAi: 'External AI rating',
        qualitySourceUserEntered: 'Source not clarified',
        qualitySourceUnknown: 'Source not specified',
        qualityNoRatings: 'No ratings',
        qualityNoAudits: 'No audits yet',
        qualityCounts: 'Ratings in selection — {count} · audits — {audits}',
        qualityAuthorsTitle: 'By author',
        qualityRecentTitle: 'Recent audits · all rating sources',
        qualityUnscored: 'unrated: {count}',
        qualitySelfCount: 'self-ratings: {count}',
        qualityShowSelf: 'Show self-ratings',
        qualityReset: 'Reset filters',
        qualitySourceNote: 'Executor self-ratings are not included in the main average.',
        qualityCompareNote: 'Compare executors with caution: their projects, tasks and review scope may differ.',
        qualitySourceUnknownNote: 'No official rating: the score source is not specified.',
        qualityFilters: 'Filters',
        qualityActiveFilters: 'Active filters: {filters}',
        qualityActiveProject: 'project: {value}',
        qualityActiveAuthor: 'author: {value}',
        qualityActiveChannel: 'channel: {value}',
        qualityActiveModel: 'model: {value}',
        qualityActiveSource: 'source: {value}',
        qualityLoading: 'Loading audit quality…',
        showAll: 'Show all reviews',
        showAllCount: 'Show all {count} reviews',
        showAllList: 'Show all ({count})',
        collapse: 'Collapse',
        unclearPrefix: 'unclear:',
        mentorByUser: 'yours',
        mentorBySelf: 'AI estimate',
        mentor: 'Mentor',
        learner: 'Understanding',
        kind_lesson: 'Lesson',
        kind_quiz: 'Quiz',
        kind_review: 'Review',
        kind_code_review: 'Code review',
        kind_explanation: 'Walkthrough',
        kind_audit: 'Audit',
        kind_improvement: 'Improvement',
        kind_unknown: 'Review',
        emptyTitle: 'Your code-check history will appear here',
        emptyText: 'File audit reports are saved here. Snippet results stay in the editor.',
        emptyProjectTitle: 'No code checks in this project yet',
        emptyProjectText: 'Choose “All projects” or run the first code check in this project — its history will appear here.',
        showAllProjects: 'Show all projects',
        readyTitle: 'Start with a ready request',
        qAudit: 'Check the current project and find errors',
        qImprove: 'Check the latest changes in the current project',
        qExplain: 'Explain what src/main.py does',
        openHint: 'Opens the “Check” tab with the editor. Audit files are selected there too.',
        featChart: 'Score history',
        featChartNote: 'Review score and understanding',
        featWeak: 'Weak topics',
        featWeakNote: 'What is below 7/10',
        featDue: 'Review queue',
        featDueNote: 'What to refresh',
        featHistory: 'Session history',
        featHistoryNote: 'Code links and open questions',
        actionOpenFailed: 'Could not open Code Mentor.',
        actionFailed: 'Could not open Code Mentor and insert the prompt.',
        openManually: 'Open the Code Mentor workspace manually from the workspaces list.',
        copyPrompt: 'Copy prompt',
        copied: 'Prompt copied',
        copyFailed: 'Could not copy automatically. Select the prompt text below and copy it manually.',
        copyHint: 'Copy the prompt and paste it into the input box in Code Mentor.',
        actionStartedTitle: 'The Code Mentor prompt is ready',
        actionStartedText: 'Code Mentor should open and put the prompt into the input box. Check it and send it yourself. If navigation failed or the box was not filled (for example, an existing draft was open), copy the prompt and paste it manually.',
        dismiss: 'Dismiss',
        moreDue: 'more: {count}',
        nextUnclearTitle: 'Explain again: {topic}',
        nextDueTitle: 'Review: {topic}',
        nextRecentTitle: 'Re-check: {topic}',
        nextUnclearPrefix: 'After the session on',
        nextUnclearSuffix: 'I will explain it again more simply, with an example and no guess questions; then you can check your understanding.',
        nextUnclearBody: 'the topic "{topic}" remained unclear: "{unclear}".',
        nextDueText: 'A topic from the review queue. Check what you still remember and close the gaps.',
        nextRecentPrefix: 'Latest review in',
        nextRecentSuffix: 'Re-check the code on this topic: errors, fixes, simplification, or speed.',
        promptCheck: 'Code Mentor: check my understanding of "{topic}" (project {project}). Ask 3–5 questions about the code, without hints, and score my understanding from the answers.',
        promptClarify: 'Code Mentor: continue with "{topic}" (project {project}). Something is still unclear: "{unclear}". Explain it again more simply, with an example and no guess questions; finish with a short summary.',
        promptAuditTopic: 'Code Mentor: check the code for "{topic}" (project {project}). Read the related files in full, show the coverage map, find errors, and suggest what to fix, simplify, or speed up. Report first, no edits.',
        promptStart: 'Code Mentor: check the current project. Read the relevant files in full, show the coverage map, find errors, and suggest what to fix, simplify, or speed up. Report first, no edits.',
        promptReadyAudit: 'Code Mentor: check the current project — find errors and show what to fix, simplify, or speed up. Read the files in full and show the coverage map. Report first, no edits.',
        promptReadyImprove: 'Code Mentor: check the latest changes in the current project — find errors and suggest what to fix, simplify, or speed up. Report and coverage map first, edits after my approval.',
        promptReadyExplain: 'Code Mentor: explain what src/main.py does and how it connects to the rest of the project. Format: what it does → step by step → limitations → summary. No guess questions.',
        projectUnknown: 'no project',
        tabsLabel: 'Code Mentor sections',
        tabCode: 'Check',
        tabProgress: 'History',
        editorTitle: 'Code',
        langLabel: 'Language',
        langOther: 'Other',
        openFile: 'Open file',
        loadSample: 'Buggy sample',
        clear: 'Clear',
        editorPlaceholder: 'Paste code here or open a file…',
        act_fix: 'Check and fix',
        act_review: 'Check only',
        act_explain: 'Explain code',
        act_improve: 'Simplify and speed up',
        modelNote: 'The model and Reasoning Effort are selected in the block above',
        modelSettingsTitle: 'Model and Reasoning Effort',
        modelSettingsSource: 'Model source',
        modelSourceInherit: 'Inherit DSH settings',
        modelSourceCustom: 'Custom model for snippets',
        modelSourceCustomProject: 'Custom model for this project',
        modelSourceOnce: 'Only for this check',
        modelSourceOnceProject: 'Only for this audit',
        modelSettingsExpand: 'Configure',
        modelSettingsCollapse: 'Collapse',
        modelOnceTag: 'for this check only',
        modelOnceTagProject: 'for this audit only',
        modelOnceHint: 'This choice is not saved and applies only until the current check ends.',
        modelProvider: 'Provider',
        modelModel: 'Model',
        modelEffort: 'Reasoning Effort',
        modelEffortDefault: 'Provider default',
        modelEffortUnsupported: 'Not supported',
        modelEffortUnknown: 'Not determined',
        modelEffective: 'Actually selected',
        modelDuringRun: 'Audit model: {model}',
        modelLoading: 'Loading models…',
        modelSaving: 'Saving…',
        modelSettingsLoadError: 'Could not load model settings.',
        modelSettingsSaveError: 'Could not save model settings.',
        modelCatalogEmpty: 'No models are available in DSH.',
        modelCatalogUnavailable: 'The DSH model catalog is unavailable. You can inherit DSH defaults.',
        modelCatalogFailures: 'Could not load models for providers: {providers}.',
        modelOptionUnavailable: 'unavailable',
        modelNotReady: 'The model for this check is unavailable. Choose another model or inherit DSH settings.',
        modelInheritedTag: 'from DSH',
        modelSavedTag: 'Code Mentor setting',
        modelIssueDshMissing: 'No default model is selected in DSH. Select one in DSH or set a custom model for Code Mentor.',
        modelIssuePreferenceMissing: 'No model is saved for this scope. Choose a model or inherit DSH settings.',
        modelIssueCatalog: 'The DSH model catalog is unavailable. Try again later or inherit DSH settings.',
        modelIssueProvider: 'The saved provider is no longer available in DSH. Choose another or inherit DSH settings.',
        modelIssueModel: 'The saved model is no longer available in DSH. Choose another or inherit DSH settings.',
        modelIssueEffortUnsupported: 'This model does not support Reasoning Effort. Clear the setting or choose another model.',
        modelIssueEffort: 'The saved Reasoning Effort is no longer available. Choose another or clear it.',
        modelIssueService: 'The DSH model service is unavailable. Try again later.',
        modelIssueGeneric: 'Could not apply model settings. Try again or inherit DSH settings.',
        modelSelectionChanged: 'Model settings changed before launch. Check the selected model and try again.',
        modelScopeNote: 'Scope: {scope}',
        modelScopeFragments: 'code snippets',
        modelScopeProject: 'project',
        modelRefresh: 'Refresh model list',
        modelSettingsSavedHint: 'The setting is stored locally and applies to Code Mentor only.',
        modelSourceInvalid: 'Saved preference is damaged',
        modelPreferenceInvalid: 'The saved model preference is damaged. Choose a model again or reset it to inherit the DSH default.',
        modelResetPreference: 'Reset preference',
        workbenchHint: 'Preview edits first. Changes apply only in the editor.',
        aiEmptyFix: 'The model returned an empty fix. The editor code was not changed.',
        chatFallback: 'Open Code Mentor in chat',
        resultTitle: 'AI result',
        thinking: 'AI is analyzing the code…',
        resultReady: 'The answer is ready.',
        thinkingNote: 'This usually takes a few seconds. You can stop it.',
        stop: 'Stop',
        stopped: 'Generation stopped.',
        retryAction: 'Retry',
        close: 'Close',
        noCodeBlock: 'Could not parse the fixed code in the model reply. The explanation is below; try again.',
        noChanges: 'No errors found — the code is unchanged.',
        changesFound: 'Changes: {count}',
        accept: 'Accept',
        reject: 'Reject',
        acceptAll: 'Accept all',
        rejectAll: 'Reject all',
        applySelected: 'Apply selected',
        acceptedCount: '{accepted} of {total} accepted',
        linesLabel: 'Lines {from}–{to}',
        showFixedCode: 'Show resulting code',
        copyCode: 'Copy code',
        copiedCode: 'Code copied',
        copyFailedShort: 'Could not copy.',
        applyDone: 'The fix has been applied to the editor.',
        revertOriginal: 'Restore original code',
        reverted: 'Original code restored.',
        aiErrorDefault: 'Could not get a model reply. Try again.',
        aiAuthError: 'DSH session is not authenticated — reload the page.',
        aiIncomplete: 'The model response ended without a completion signal. Try again.',
        aiFormatUnclear: 'The model response could not be parsed safely: markers are ambiguous or missing. Only the explanation is shown; no changes were applied.',
        emptyCodeError: 'Paste some code into the editor first.',
        tooLargeFile: 'The file is over 80,000 characters — split it into parts.',
        fileReadError: 'Could not read the file.',
        insertBefore: 'Insert before line {n}',
        disclaimer: 'AI can make mistakes. Review edits and run tests.',
        staleResult: 'The code changed after the request. Run the check again before applying edits.',
        modeLabel: 'Work mode',
        modeCode: 'Check snippet',
        modeProject: 'Check files',
        modeHintCode: 'Paste code or open a file to review.',
        modeHintProject: 'Your project stays unchanged.',
        auditTitle: 'New audit',
        historyAll: 'All projects',
        historyCurrent: 'This project only',
        historyNoMatches: 'No reports for this project yet.',
        differentProject: 'Report for “{report}”. The form is set to “{form}”. Rating and copying apply to the open report.',
        expandReading: 'Expand report',
        closeReading: 'Back to form',
        scanDetails: 'Scan limitations · {count}',
        editorLanguage: 'Language',
        ordinaryAverage: 'Average excludes self-ratings',
        historyScopeLabel: 'History · {project}',
        nameCollision: 'Several projects share the name “{project}”. Open “All projects” and check the report before rating it.',
        auditProject: 'Project',
        auditPathLabel: 'Project folder',
        auditPathPlaceholder: 'For example, C:\\Projects\\MyApp',
        auditAddPath: 'Add folder',
        auditPathInvalid: 'Enter an absolute folder path, for example C:\\Projects\\MyApp.',
        auditProjectMissing: '{name} — folder not found',
        auditProjectsLoading: 'Loading projects…',
        auditProjectsError: 'Could not load the project list.',
        auditNoProjects: 'No projects are available yet: add a folder path below or refresh the list.',
        auditFilesTitle: 'Files to check',
        auditFilesHint: 'Select files to send.',
        auditFilesLoading: 'Reading project files…',
        auditFilesError: 'Could not read the project files.',
        auditFilesEmpty: 'No suitable source files in this project.',
        auditFilesSearch: 'Search paths…',
        auditSelectHint: 'Click to select or deselect a file, Shift+click to select a range. Only visible files are affected.',
        auditClearHint: 'Clears all marks, including hidden ones, and resets the range anchor.',
        auditColFile: 'File',
        auditColSize: 'Lines · chars',
        auditRangePartial: 'Added {added} file(s); {blocked} did not fit in the limit.',
        auditRangeStopped: 'The range stopped at “{path}”: it does not fit in the limit. Files added: {added}.',
        auditSelectAllPartial: 'Selected {selected} of {total} visible — the rest do not fit in the limit.',
        auditFilesNothingFound: 'No files found.',
        auditRootGroup: 'root',
        auditSelectAll: 'Select all',
        auditClearSelection: 'Clear',
        auditSelected: 'Selected {selected} of {total} · {chars} of {limit} chars',
        auditLimit: 'Up to {batches} batches',
        auditCharsNote: 'Characters include line numbers and batch headers, exactly as the files are sent to the model.',
        auditLimitExceeded: 'Selection is over the limit — deselect some files.',
        auditSelectExceeds: 'This file does not fit in the limit with the current selection.',
        auditSelectAllExceeds: 'All files do not fit in the limit — select by folder or one by one.',
        auditHiddenSelected: 'Hidden by filter: {count} — not included in the request',
        auditSkippedDirs: 'Directories outside the scan list were not checked: {dirs}.',
        auditContextTooSmall: 'The selected model’s context window is too small for a full audit. Choose a model with a larger context window.',
        auditPayloadTooLarge: 'The request is larger than 512 KB. Select fewer files.',
        auditIncomplete: 'The stream ended without server confirmation. The report was not saved. Run the audit again.',
        auditGroupExceeds: 'Folder “{dir}” does not fit in the limit with the current selection.',
        auditGroupPartial: 'Folder “{dir}”: {added} file(s) added; {blocked} did not fit in the limit.',
        auditFileMeta: '{lines} lines · {chars} chars',
        auditTruncated: 'The file list is capped — some files are not shown.',
        auditScanLimit: 'Scanner limit: {files} files, {chars} characters.',
        auditSkippedLarge: 'Large files (>400 KB) are not included: {count}.',
        auditQuestion: 'What to check? (optional)',
        auditQuestionPlaceholder: 'For example: mail sync, error handling, security…',
        auditRun: 'Run audit',
        auditRunning: 'Audit in progress…',
        auditPreparing: 'Preparing files: {batches} batches…',
        auditBatch: 'Batch {index} of {total}',
        auditRetry: 'Retrying batch {index} of {total} · attempt {attempt} of {maxAttempts}…',
        auditFilesInBatch: 'Batch files: {files}',
        auditReportPhase: 'Combining batch results…',
    auditReportSingle: 'The model is analyzing the files and writing the report…',
    auditVerifyLabel: 'Re-verify severe findings',
    auditVerifyCost: 'Up to 3 additional requests to the selected model; it may receive additional fragments of the already selected files.',
    auditVerifyHint: 'Without this mode only programmatic link and quote checking runs. Unverified severe findings stay under “Needs check”.',
    auditPreliminary: 'Preliminary stream before verification. Final statuses appear after verification completes.',
    auditVerifyLinks: 'Verifying links and quotes…',
    auditVerifyReview: 'Re-verification · group {group} of {groups}…',
    auditVerifySkipped: 'Additional re-verification was not performed.',
    auditVerifyReasonNotEnabled: 're-verification is not enabled',
    auditVerifyReasonNoCandidates: 'there are no candidates to re-verify',
    auditVerifyReasonNoValid: 'no candidates have valid references',
    auditVerifyReasonExtraction: 'structured candidates could not be extracted',
    auditVerifyReasonStopped: 'stopped by the user',
    auditVerifyReasonAttemptLimit: 'the 3-attempt limit was reached',
    auditVerifyReasonBudget: 'not enough context space',
    auditVerifyReasonFailed: 'the re-verification request failed',
    auditVerifyReasonPartial: 'the re-verification response was parsed partially',
    auditVerifyDone: 'Re-verification complete.',
    auditEvidenceTitle: 'Evidence check',
    auditEvidenceOld: 'Evidence verification was not performed. Below is the full original report.',
    auditEvidenceInvalid: 'The saved evidence check is corrupted and hidden. Only the safe report text is shown.',
    auditEvidenceCardError: 'Could not display this hypothesis card; other data is preserved.',
    auditEvidenceCoverage: 'Files: planned {planned}, sent {sent}, processed {processed}. Sections: sent {sentSections}, processed {processedSections}.',
    auditEvidenceHypotheses: 'Unique hypotheses: {unique} · merged duplicates: {duplicates}',
    auditEvidenceVerified: 'Severe hypotheses verified: {verified}',
    auditEvidenceSevere: 'Severe hypotheses: {totalSevere} · confirmed: {severe}. All confirmed: {verified}.',
    auditEvidencePartial: 'Re-verification is incomplete: {reason}.',
    auditEvidenceRequested: 'Requested references (not confirmed by the snapshot):',
    auditEvidenceReasonReviewNotRun: 'separate review pass was not performed',
    auditEvidenceReasonMinor: 'local finding outside mandatory re-verification',
    auditEvidenceReasonMissingContext: 'context is missing',
    auditEvidenceReasonBudget: 'did not fit into the context limit',
    auditEvidenceReasonLimit: 'attempt limit reached',
    auditEvidenceReasonStopped: 're-verification was stopped',
    auditEvidenceReasonFailed: 'the review request failed',
    auditEvidenceReasonNotAttempted: 'the group was not sent for review',
    auditEvidenceReasonNeedsCheck: 'additional verification is required',
    auditEvidenceReasonConflicting: 'the review returned conflicting decisions',
    auditEvidenceReasonInvalidDecision: 'the review decision is invalid',
    auditEvidenceReasonClaimChanged: 'the review changed the original claim',
    auditEvidenceReasonRefuteProof: 'refutation without verifiable references',
    auditEvidenceReasonRefuteInvalid: 'refutation references do not match the transmitted text',
    auditEvidenceReasonConfirmReason: 'confirmation without a justification',
    auditEvidenceReasonConfirmWeakReason: 'the justification is not connected to the claim or supporting lines',
    auditEvidenceReasonConfirmUnresolvedMissing: 'the claim still has an unresolved missing-data gap',
    auditEvidenceReasonRefuteWeakReason: 'the counter-evidence is not connected to the claim or supporting lines',
    auditEvidenceReasonRefuteUnresolvedMissing: 'the claim still has an unresolved missing-data gap',
    auditEvidenceReasonConfirmChain: 'the claim is missing its condition, action or effect',
    auditEvidenceReasonConfirmGrounding: 'the cited code does not establish the claim',
    auditEvidenceReasonConfirmInvalid: 'confirmation references do not match the transmitted text',
    auditEvidenceReasonNotEnabled: 'additional re-verification is disabled',
    auditEvidenceReasonReviewConfirmed: 'confirmed by the review',
    auditEvidenceReasonReviewRefuted: 'refuted by the review',
    auditEvidenceReasonReviewMissing: 'the review response has no decision for this hypothesis',
    auditEvidenceNoneConfirmed: 'No confirmed severe findings yet; some hypotheses need checking or more context.',
    auditReviewRejected: 'some decisions failed evidence checks',
    auditReviewIncomplete: 'some decisions could not be verified',
    checkCount: 'Checks',
    checkAvg: 'Average score',
    checkLatest: 'Latest score',
    checkUnrated: 'Unrated',
    checkScored: 'Rated · {count}',
    checkScope: 'Across all checks',
    checkSelf: 'Includes self-ratings',
    checkScores: 'Check scores',
    studyHint: 'No learning sessions yet. See Checks for review scores.',
    auditEvidenceQuestions: 'Unconfirmed findings',
    auditEvidenceMain: 'Confirmed in code or by run',
    auditEvidenceCollapsed: 'Refuted, invalid references, duplicates and suggestions',
    auditEvidenceAttempts: 'Requests: {attempts} · replies by finding: {answered} · usable: {processed} · rejected: {rejected} · unanswered: {remaining} · input: {chars} chars · time: {seconds}s',
    auditEvidenceTokens: 'Provider tokens: {tokens}',
    auditEvidenceBuilt: 'Verification source: {mode}',
    auditEvidenceEmpty: 'No structured candidates found in the response. This does not mean there are no errors.',
    auditEvidenceEmptyList: 'The model returned an empty candidate list: no severe hypotheses were claimed. This does not mean there are no errors.',
    auditEvidenceMissingBlock: 'The model did not provide a structured block of critical and major hypotheses. Automatic quote verification did not run for them; this does not mean there are no errors.',
    auditEvidenceParseBroken: 'Structured candidates were parsed partially; this does not mean there are no errors.',
    auditEvidenceNoStructured: 'No structured candidates. This does not mean there are no errors.',
    auditEvidenceQuestionsEmpty: 'No hypotheses need checking or more context.',
    auditEvidenceCollapsedEmpty: 'No refuted hypotheses, invalid references, duplicates or suggestions.',
    auditEvidenceHidden: 'Fragment hidden as a potential secret.',
    auditEvidenceTruncated: 'The stored quote was truncated.',
    auditEvidenceActual: 'Actual line',
    auditEvidenceOffered: 'Submitted quote',
    auditEvidenceProblem: 'Reference issue',
    auditEvidenceReviewerComment: 'Review comment',
    auditEvidenceSeverityCritical: 'Critical',
    auditEvidenceSeverityMajor: 'Major',
    auditEvidenceSeverityMinor: 'Minor',
    auditEvidenceSeveritySuggestion: 'Suggestion',
    auditEvidenceParseError: 'The service candidate block is malformed; the verified part is shown and the original response is not treated as an empty findings list.',
    auditEvidenceReasons: 'Reasons and limitations',
    auditEvidenceLocation: 'File',
    auditEvidenceCondition: 'Condition',
    auditEvidenceAction: 'Action',
    auditEvidenceEffect: 'Effect',
    auditEvidenceCheck: 'Check',
    auditEvidenceFix: 'Fix',
    auditEvidenceMissing: 'Needed',
    auditEvidenceReason: 'Reason',
    auditEvidenceRefs: 'Basis',
    auditEvidenceBatch: ' · batch {batch}',
    auditEvidenceNoFix: 'No fix offered: the finding is not confirmed.',
    auditEvidenceDuplicateNote: 'Merged duplicates: {count}',
    auditEvidenceStatusVerifiedCode: 'Verified by code',
    auditEvidenceStatusReproduced: 'Confirmed by run',
    auditEvidenceStatusNeedsCheck: 'Needs check',
    auditEvidenceStatusMissingContext: 'Missing context',
    auditEvidenceStatusRefuted: 'Refuted',
    auditEvidenceStatusInvalid: 'Invalid reference or quote',
    auditEvidenceStatusSuggestion: 'Suggestion',
    auditEvidenceReviewMode: 'repeat analysis by the same model',
    auditEvidenceProgrammaticMode: 'programmatic link check',
        auditReportTitle: 'Audit report',
        auditDone: 'Report is ready.',
        auditStopped: 'Audit stopped. The report was not saved.',
        auditError: 'Could not run the audit. Try again.',
        auditNeedProject: 'Select a project.',
        auditNeedFiles: 'Select at least one file.',
        auditDisclaimer: 'AI can make mistakes. The report does not replace tests and human review.',
        auditCopy: 'Copy report',
        auditCopied: 'Report copied',
        auditStale: 'Settings for the next audit have changed.',
        auditSaved: 'Report saved: {path}.',
        auditSavedScore: 'An entry was added to the review history.',
        auditSaveError: 'The report is ready, but saving it to history failed: {message}',
        auditSelectFile: 'Select file {path}',
        auditRunAgain: 'Run again',
        auditHistoryHint: 'Open a report without changing the selected files.',
        auditHistoryEmpty: 'No saved audits yet.',
        auditHistoryLoading: 'Loading audit history…',
        auditBlocked: 'History is read-only due to a recovery conflict. Back up reports, scores and the journal, verify the copy and refresh history.',
        auditCorrupt: 'The journal is damaged. History is read-only. Back up reports, scores and the journal, verify the copy before recovery and refresh history.',
        auditDeferred: 'Saving or cleanup is pending. Refresh history.',
        auditHistoryError: 'Could not load audit history.',
        auditHistoryDelete: 'Delete audit',
        auditHistoryDeleteConfirm: 'Delete the report and its score from history?',
        auditHistoryDeleteYes: 'Delete',
        auditHistoryDeleteNo: 'Cancel',
        auditHistoryDeleted: 'Audit deleted.',
        auditHistoryDeleteError: 'Could not delete the audit.',
        auditOpenError: 'Could not open the report.',
        auditHistoryNoScore: 'Not rated',
        auditRateLabel: 'Mentor score',
        auditRateHint: 'From 0 to 10. The score appears in History. Clarifying the source keeps a separate self-rating intact.',
        auditRatePlaceholder: '0–10',
        auditRateSave: 'Save score',
        auditRateSaving: 'Saving score…',
        auditRateSaved: 'Score saved.',
        auditRateInvalid: 'Enter a number from 0 to 10.',
        auditRateError: 'Could not save the score.',
        auditRateSourceLabel: 'Rated by',
        auditRateSourceMine: 'My rating',
        auditRateSourceExternal: 'Another AI rating',
        auditRateSourceLegacy: 'Source not clarified (as before)',
        auditRateSourceUnknown: 'Source not specified (as before)',
        auditRateReviewer: 'Reviewer name (optional)',
        auditRateReviewerPlaceholder: 'e.g. reviewer-name',
        auditRateReviewerInvalid: 'Reviewer name must be short (up to 80 characters).',
        auditRateSelfKept: 'Self-rating {score}/10 is kept separately and not included in the main average.',
        auditClarifyAction: 'Clarify author and score source',
        auditClarifyTitle: 'Clarify attribution',
        auditClarifyHint: 'Changes are saved only by "Save clarification". The score, date and report stay unchanged; correcting the source does not replace a separate self-rating.',
        auditClarifyAuthor: 'Executor',
        auditClarifyAuthorPlaceholder: 'deepseek, codex, claude, gemini or another identifier',
        auditClarifyChannel: 'Channel',
        auditClarifyProvider: 'Provider (optional)',
        auditClarifyModel: 'Model (optional)',
        auditClarifySource: 'Score source',
        auditClarifySave: 'Save clarification',
        auditClarifySaving: 'Saving clarification…',
        auditClarifyCancel: 'Cancel',
        auditClarifySaved: 'Clarification saved.',
    auditClarifyError: 'Could not save the clarification.',
    auditClarifySelfConflict: 'This report already has a separate self rating. It cannot be overwritten by reclassifying another score.',
        auditClarifyNoChanges: 'No changes to save.',
        auditClarifyChanges: 'Will change:',
        auditClarifyNone: 'not specified',
        auditClarifyNoScoreSource: 'The score source can be clarified after a score is given.',
        auditClarifyAuthorInvalid: 'Enter an executor identifier: up to 40 letters, digits, dot, hyphen or underscore.',
        auditWhoChecked: 'Checked by',
        auditWhoRated: 'Rated by',
        auditMetaChannel: 'Channel',
        auditMetaModel: 'Model',
        auditMetaVersion: 'Version',
        auditMetaAuthorship: 'Authorship source',
        auditMetaReviewer: 'External reviewer',
        auditAuthorshipRuntime: 'from launch',
        auditAuthorshipManual: 'manual',
        auditAuthorshipUnknown: 'unknown',
        auditExecutorUnknown: 'Author not specified',
        auditExecutorOther: 'Other executor',
        auditExecutorDeepseek: 'DeepSeek',
        auditExecutorCodex: 'Codex',
        auditExecutorClaude: 'Claude',
        auditExecutorGemini: 'Gemini',
        auditChannelPlugin: 'Code Mentor plugin',
        auditChannelDshChat: 'DSH chat',
        auditChannelExternal: 'External review',
        auditChannelUnknown: 'Channel not specified',
        ratingSourceHuman: 'User rating',
        ratingSourceExternalAi: 'Another AI rating',
        ratingSourceUserEntered: 'Source not clarified',
        ratingSourceSelf: 'Self-rating',
        ratingSourceUnknown: 'Source not specified',
        auditCoverageSummary: 'Previously checked {audited} of {total} · {remaining} remaining',
        auditCoverageChanged: 'changed since audit: {count}',
        auditCoverageUnavailable: 'Coverage map is unavailable: the review state of files is unknown — files are not marked as new or audited.',
        auditCoverageUnavailableConflict: 'Coverage map is unavailable: data recovery has not completed because of a conflict. Check the reason and refresh coverage.',
        auditCoverageUnavailableRead: 'Coverage map is unavailable: stored reports or the coverage map could not be read.',
        auditStatusNew: 'Not audited',
        auditStatusAudited: 'Audited',
        auditStatusChanged: 'Changed',
        auditStatusUnknown: 'State unknown',
        auditFileAuditedAt: 'Last audit: {date}',
        auditFilterAll: 'All · {count}',
        auditFilterRemaining: 'Remaining · {count}',
        auditFilterChanged: 'Changed · {count}',
        auditFilterAudited: 'Audited · {count}',
        auditSelectAllHint: 'Selects files visible in the current filter and search.',
        auditGroupCount: '{dir} · {selected} of {total}',
        auditLimitBlocked: 'Did not fit the limit: {count} files · {chars} characters',
        auditLimitBlockedOne: 'Did not fit the limit: {count} file · {chars} characters',
        auditLimitBlockedFew: 'Did not fit the limit: {count} files · {chars} characters',
        auditLimitBlockedMany: 'Did not fit the limit: {count} files · {chars} characters',
        auditGroupPartialOne: 'Folder “{dir}”: {added} file(s) added; {count} file did not fit the limit.',
        auditGroupPartialFew: 'Folder “{dir}”: {added} file(s) added; {count} files did not fit the limit.',
        auditGroupPartialMany: 'Folder “{dir}”: {added} file(s) added; {count} files did not fit the limit.',
        auditRangeBlockedOne: 'Did not fit the limit: {count} file.',
        auditRangeBlockedFew: 'Did not fit the limit: {count} files.',
        auditRangeBlockedMany: 'Did not fit the limit: {count} files.',
        auditEmptyMerged: 'The selected fragments produce empty code: the editor is unchanged, and this result cannot be applied or copied.',
        auditDepthLimited: 'Scan depth is limited ({limit}): deeper directories were not checked — {dirs}.',
        auditReadErrors: 'Directories that could not be read: {count} · {paths}.',
        auditSkippedUnreadable: 'Files that could not be read: {count} · {paths}.',
        auditSkippedUnreadableCount: 'Files that could not be read: {count}.',
        auditSkippedBinary: 'Binary files not included: {count}.',
        auditSkippedEmpty: 'Empty files not included: {count}.',
        auditScanExplanation: 'The plugin reads eligible files locally for the list and coverage. The model receives the task and only selected files visible under the current filters.',
        auditSuccessRemaining: 'Sent files were cleared. Outside the filter {count} remain selected — they were not in the request.',
        auditStoppedUnknown: 'Audit stopped. If saving had already started, check history: the report may have been saved.',
        auditConnectionLost: 'Connection lost. Check history: the report may have been saved.',
        auditHistoryRefresh: 'Refresh history',
        auditDeleteCoverageWarn: 'The report was deleted, but the coverage map could not be cleared.',
        auditDeleteDashboardWarn: 'The report was deleted, but the dashboard update failed: {message}',
        auditDeleteDashboardWarnGeneric: 'The report was deleted, but the dashboard update failed.',
        auditDeleteCleanupPending: 'The report was deleted, but temporary files have not been removed yet. Retry cleanup.',
        auditRetryCleanup: 'Retry cleanup',
        auditCleanupRetried: 'Temporary-file cleanup finished.',
        auditCleanupRetryError: 'Could not finish cleanup. Check history and retry.',
        auditCoverageRefresh: 'Refresh coverage',
        auditPartialTitle: 'Partial result · final report was not produced',
        auditPartialNote: 'Intermediate replies are shown below. They were not saved to history or coverage, and file marks were kept.',
        auditPartialBatch: 'Batch {index} of {total}',
        auditPartialFailed: 'Stopped at batch {index} of {total}',
        auditPartialCopyAll: 'Copy all replies',
        auditPartialCopied: 'Replies copied',
        auditReportFiles: 'Files sent: {count}',
        auditReportFindings: 'Go to findings',
        auditReportRate: 'Rate',
        auditReportMetaFiles: 'Files in review: {count}',
        auditReportNoFindings: 'Findings section was not found — showing the full report.',
        auditReportFull: 'Full document',
        auditReportCoverage: 'Coverage map',
        auditUnclearCodePrefix: 'Still to check:',
        auditLinkNotFound: 'Could not open the report from history.',
        nextLimitationsTitle: 'Check limitations: {topic}',
        nextLimitationsText: 'After “{topic}” some questions remained unchecked: “{unclear}”. These are code-audit limitations, not a learning gap.',
        nextAuditTitle: 'Continue audit: {topic}',
        nextAuditOpenReport: 'Open report',
        nextAuditContinue: 'Continue audit',
        nextAuditHistory: 'Open project history',
        kpiMentorScored: '{scored} of {total} sessions · includes self-ratings',
        noScoreShort: 'Not rated',
        auditConfirmTitle: 'Delete report',
        auditConfirmUnlinked: 'No linked score was found. Scores will remain in history.',
        auditConfirmAmbiguous: 'Several possible score records were found — deleting the report will not touch them.',
        auditConfirmWithScore: 'Delete the report and its {score}/10 score?',
        auditConfirmNoScore: 'Delete the report without a score?',
        auditVerifiedByContent: 'by content',
        auditVerifiedByDate: 'by date',
        auditSavedSource: 'Saved report',
        auditNewSource: 'New report',
        auditGoToReport: 'Go to report',
        auditPartialMemo: 'Answer for batch {index} of {total}: {files}',
        auditPartialCopy: 'Copy answer',
        auditHistoryDeleteConfirmTitle: 'Confirm deletion',
        auditLinkAmbiguous: 'The report-score link is ambiguous — project history opened, choose the report manually.',
        auditLinkConflict: 'The report-score link conflicts — project history opened, choose the report manually.',
        auditLinkMissing: 'The report was not found in project history — history opened, refresh the list.',
        auditConfirmConflict: 'The report-score link conflicts. Disputed scores will remain in history.',
        auditDisputedPreserved: 'Disputed scores were kept in history.',
        auditVersionChanged: 'The report or history changed. The list was refreshed — confirm the action again.',
        auditDocumentNotReady: 'The report is ready, but the record is not confirmed yet. Refresh history.',
        auditWarningFinalizePending: 'The report is saved, but the history record is not confirmed yet. Refresh history.',
        auditWarningCleanupPending: 'The report is saved, but temporary files have not been removed yet. Retry refreshing history.',
        auditWarningDashboard: 'The report is saved, but the dashboard could not be updated. Rebuild the dashboard.',
        auditWarningCoverage: 'The report is saved, but the verified-files map could not be updated. Refresh coverage.',
        auditWarningSave: 'The report is ready, but it could not be saved to history. Try again.',
        auditWarningOther: 'Some saving steps are unfinished — refresh history or retry the operation.',
        auditDashboardWarning: 'The report was saved, but the dashboard update failed: {message}',
        auditDashboardRebuilt: 'Dashboard rebuilt.',
        auditRebuildDashboard: 'Rebuild dashboard',
        auditDashboardRebuildError: 'Could not rebuild the dashboard.',
        auditCoverageCorrupt: 'The coverage file is corrupted — the map is unavailable.',
        auditCoverageRecovered: 'The coverage map was recovered after a failure.',
        auditGroupStateAll: 'the whole folder is selected',
        auditGroupStatePartial: 'part of the folder is selected',
        auditGroupStateNone: 'nothing is selected',
        auditLinkNone: 'No linked score',
        auditLinkAmbiguousShort: 'Ambiguous link',
        auditLinkConflictShort: 'Link conflict',
        auditStorageBusy: 'Storage is busy or recovering — try again later.',
        auditReportFileRanges: '{path} · lines {ranges}',
      },
      zh: {
        nav: 'Code Mentor',
        title: 'Code Mentor',
        subtitle: '代码检查 · 修复 · 简化与提速',
        allProjects: '所有项目',
        refresh: '刷新',
        refreshing: '正在刷新…',
        startAudit: '检查代码',
        nextStep: '下一步',
        checkMe: '检查知识',
        checkCode: '检查代码',
        explainAgain: '再讲解一次',
        openCodeMentor: '打开 Code Mentor',
        loading: '正在加载进度…',
        errorTitle: '无法加载进度',
        errorText: '无法读取 Code Mentor 数据。请检查 code-mentor 文件夹是否存在，然后重试。',
        retry: '重试',
        refreshError: '无法刷新数据。当前显示上次加载的状态。',
        kpiSessions: '学习次数',
        kpiSessionsNote: '在历史记录中',
        kpiMentor: '导师',
        kpiMentorNote: '平均检查评分',
        kpiLearner: '理解度',
        kpiLearnerNote: '来自知识检查',
        kpiDue: '待复习',
        kpiDueNone: '暂无需复习',
        kpiDueOverdue: '已逾期',
        chartTitle: '评分历史',
        chartSubtitle: '最近 7 次检查 · 评分 0–10',
        legendMentor: '导师',
        legendLearner: '理解度',
        chartEmpty: '暂无评分可绘制。',
        chartHint: '将鼠标悬停在数据点上查看主题',
        dueTitle: '待复习',
        dueSubtitle: '已到复习日期的主题',
        dueEmpty: '没有逾期复习。',
        today: '今天',
        overdue: '已逾期',
        weakTitle: '薄弱主题',
        weakSubtitle: '最近一次检查中理解度低于 7/10',
        weakEmpty: '没有薄弱主题。',
        recentTitle: '最近检查',
        recentSubtitle: '最新的在前',
        checksTitle: '检查历史',
        checksSubtitle: '最新的检查在前',
        checksEmpty: '还没有代码检查。',
        openReport: '打开报告',
        progressChecks: '检查',
        progressLearning: '学习',
        progressViewsLabel: '历史分区',
        askChat: '在聊天中提问',
        metricsLabel: '摘要',
        qualityTitle: '审计质量',
        qualitySubtitle: '不含执行者自评的平均评分',
        qualityAllProjects: '所有项目',
        qualityAllAuthors: '所有作者',
        qualityNoSelf: '不含自评',
        qualityAuthor: '作者',
        qualityAuthorUnknown: '未指定作者',
        qualityChannel: '渠道',
        qualityAllChannels: '所有渠道',
        qualityModel: '模型',
        qualityAllModels: '所有模型',
        qualitySource: '评分来源',
        qualityAllSources: '所有来源',
        qualitySourceSelf: '自评',
        qualitySourceHuman: '用户评分',
        qualitySourceExternalAi: '其他 AI 评分',
        qualitySourceUserEntered: '来源未说明',
        qualitySourceUnknown: '来源未指定',
        qualityNoRatings: '暂无评分',
        qualityNoAudits: '暂无审计',
        qualityCounts: '所选范围内评分 — {count} · 审计 — {audits}',
        qualityAuthorsTitle: '按作者',
        qualityRecentTitle: '最近审计 · 所有评分来源',
        qualityUnscored: '未评分：{count}',
        qualitySelfCount: '自评：{count}',
        qualityShowSelf: '显示自评',
        qualityReset: '重置筛选',
        qualitySourceNote: '执行者自评不计入主要平均分。',
        qualityCompareNote: '比较执行者时请谨慎：他们的项目、任务和审查范围可能不同。',
        qualitySourceUnknownNote: '无官方评分：未指定评分来源。',
        qualityFilters: '筛选',
        qualityActiveFilters: '生效的筛选：{filters}',
        qualityActiveProject: '项目：{value}',
        qualityActiveAuthor: '作者：{value}',
        qualityActiveChannel: '渠道：{value}',
        qualityActiveModel: '模型：{value}',
        qualityActiveSource: '来源：{value}',
        qualityLoading: '正在加载审计质量…',
        showAll: '显示所有检查',
        showAllCount: '显示全部 {count} 次检查',
        showAllList: '显示全部（{count}）',
        collapse: '收起',
        unclearPrefix: '不清楚：',
        mentorByUser: '你的',
        mentorBySelf: 'AI 估算',
        mentor: '导师',
        learner: '理解度',
        kind_lesson: '课程',
        kind_quiz: '测验',
        kind_review: '审查',
        kind_code_review: '代码审查',
        kind_explanation: '代码讲解',
        kind_audit: '审计',
        kind_improvement: '改进',
        kind_unknown: '审查',
        emptyTitle: '你的代码检查历史将显示在这里',
        emptyText: '文件审查报告会保存在这里。代码片段的检查结果仅在编辑器中显示。',
        emptyProjectTitle: '此项目暂无代码检查记录',
        emptyProjectText: '选择“所有项目”，或在此项目中运行第一次代码检查——其历史将显示在这里。',
        showAllProjects: '显示所有项目',
        readyTitle: '用现成请求开始',
        qAudit: '检查当前项目并找出错误',
        qImprove: '检查当前项目的最新改动',
        qExplain: '讲解 src/main.py 的作用',
        openHint: '打开带编辑器的“检查”标签。审核文件也在那里选择。',
        featChart: '评分历史',
        featChartNote: '检查评分与理解度',
        featWeak: '薄弱主题',
        featWeakNote: '低于 7/10 的内容',
        featDue: '复习队列',
        featDueNote: '需要巩固的内容',
        featHistory: '会话历史',
        featHistoryNote: '代码链接与未决问题',
        actionOpenFailed: '无法打开 Code Mentor。',
        actionFailed: '无法打开 Code Mentor 并插入提示词。',
        openManually: '请从工作区列表中手动打开 Code Mentor 工作区。',
        copyPrompt: '复制提示词',
        copied: '已复制提示词',
        copyFailed: '无法自动复制。请选择下方的提示词文本并手动复制。',
        copyHint: '复制提示词并粘贴到 Code Mentor 的输入框中。',
        actionStartedTitle: 'Code Mentor 提示词已就绪',
        actionStartedText: 'Code Mentor 应会打开并将提示词填入输入框。请检查后自行发送。如果跳转失败或输入框未填入（例如已有草稿打开），请复制提示词并手动粘贴。',
        dismiss: '关闭',
        moreDue: '更多：{count}',
        nextUnclearTitle: '再讲解一次：{topic}',
        nextDueTitle: '复习：{topic}',
        nextRecentTitle: '重新检查：{topic}',
        nextUnclearPrefix: '在关于该主题的会话之后，',
        nextUnclearSuffix: '我会用更简单的方式、配合示例再讲解一次，不提问猜测；然后你可以检查自己的理解。',
        nextUnclearBody: '“{topic}”仍不清楚：“{unclear}”。',
        nextDueText: '复习队列中的一个主题。检查你还记得什么，并查漏补缺。',
        nextRecentPrefix: '最近一次检查在项目',
        nextRecentSuffix: '就此主题重新检查代码：错误、修复、简化或提速。',
        promptCheck: 'Code Mentor：检查我对“{topic}”的理解（项目 {project}）。就代码提出 3–5 个问题，不要提示，并根据回答给我的理解打分。',
        promptClarify: 'Code Mentor：继续讲解“{topic}”（项目 {project}）。还有不清楚的地方：“{unclear}”。请用更简单的方式配合示例再讲解一次，不要提出猜测性问题；最后给出简短总结。',
        promptAuditTopic: 'Code Mentor：检查与“{topic}”相关的代码（项目 {project}）。请完整阅读相关文件，展示覆盖范围图，找出错误，并建议修复、简化或提速之处。先给出报告，不要修改。',
        promptStart: 'Code Mentor：检查当前项目。请完整阅读相关文件，展示覆盖范围图，找出错误，并建议修复、简化或提速之处。先给出报告，不要修改。',
        promptReadyAudit: 'Code Mentor：检查当前项目——找出错误，并指出需要修复、简化或提速的地方。请完整阅读文件并展示覆盖范围图。先给出报告，不要修改。',
        promptReadyImprove: 'Code Mentor：检查当前项目的最新改动——找出错误，并建议修复、简化或提速之处。先给出报告和覆盖范围图，经我批准后再修改。',
        promptReadyExplain: 'Code Mentor：讲解 src/main.py 的作用以及它与项目其他部分的联系。格式：作用 → 分步说明 → 限制 → 总结。不要提出猜测性问题。',
        projectUnknown: '无项目',
        tabsLabel: 'Code Mentor 分区',
        tabCode: '检查',
        tabProgress: '历史',
        editorTitle: '代码',
        langLabel: '语言',
        langOther: '其他',
        openFile: '打开文件',
        loadSample: '含错误的示例',
        clear: '清除',
        editorPlaceholder: '在此粘贴代码或打开文件…',
        act_fix: '检查并修复',
        act_review: '仅检查',
        act_explain: '讲解代码',
        act_improve: '简化并提速',
        modelNote: '模型与推理强度在上方选择',
        modelSettingsTitle: '模型与推理强度',
        modelSettingsSource: '模型来源',
        modelSourceInherit: '继承 DSH 设置',
        modelSourceCustom: '代码片段使用自定义模型',
        modelSourceCustomProject: '此项目使用自定义模型',
        modelSourceOnce: '仅本次检查',
        modelSourceOnceProject: '仅本次审计',
        modelSettingsExpand: '设置',
        modelSettingsCollapse: '收起',
        modelOnceTag: '仅本次检查',
        modelOnceTagProject: '仅本次审计',
        modelOnceHint: '此选择不会保存，仅在本次检查结束前生效。',
        modelProvider: '提供商',
        modelModel: '模型',
        modelEffort: '推理强度',
        modelEffortDefault: '提供商默认',
        modelEffortUnsupported: '不支持',
        modelEffortUnknown: '未确定',
        modelEffective: '当前实际选择',
        modelDuringRun: '检查模型：{model}',
        modelLoading: '正在加载模型列表…',
        modelSaving: '正在保存…',
        modelSettingsLoadError: '无法加载模型设置。',
        modelSettingsSaveError: '无法保存模型设置。',
        modelCatalogEmpty: 'DSH 中没有可用模型。',
        modelCatalogUnavailable: 'DSH 模型目录不可用。可以继承 DSH 默认设置。',
        modelCatalogFailures: '无法获取以下提供商的模型：{providers}。',
        modelOptionUnavailable: '不可用',
        modelNotReady: '检查所用模型不可用。请选择其他模型或继承 DSH 设置。',
        modelInheritedTag: '来自 DSH',
        modelSavedTag: 'Code Mentor 设置',
        modelIssueDshMissing: 'DSH 中未选择默认模型。请在 DSH 中选择，或为 Code Mentor 指定自定义模型。',
        modelIssuePreferenceMissing: '此范围未保存模型。请选择模型或继承 DSH 设置。',
        modelIssueCatalog: 'DSH 模型目录不可用。请稍后重试或继承 DSH 设置。',
        modelIssueProvider: '保存的提供商在 DSH 中已不可用。请选择其他提供商或继承 DSH 设置。',
        modelIssueModel: '保存的模型在 DSH 中已不可用。请选择其他模型或继承 DSH 设置。',
        modelIssueEffortUnsupported: '此模型不支持推理强度。请清除该设置或选择其他模型。',
        modelIssueEffort: '保存的推理强度已不可用。请选择其他强度或清除该设置。',
        modelIssueService: 'DSH 模型服务不可用。请稍后重试。',
        modelIssueGeneric: '无法应用模型设置。请重试或继承 DSH 设置。',
        modelSelectionChanged: '启动前模型设置已更改。请检查所选模型后重试。',
        modelScopeNote: '范围：{scope}',
        modelScopeFragments: '代码片段',
        modelScopeProject: '项目',
        modelRefresh: '刷新模型列表',
        modelSettingsSavedHint: '此设置保存在本地，仅应用于 Code Mentor。',
        modelSourceInvalid: '已保存的设置已损坏',
        modelPreferenceInvalid: '已保存的模型设置已损坏。请重新选择模型或重置为继承 DSH 默认设置。',
        modelResetPreference: '重置设置',
        workbenchHint: '先预览修改。改动仅应用于编辑器。',
        aiEmptyFix: '模型返回了空的修复结果。编辑器中的代码未改动。',
        chatFallback: '在聊天中打开 Code Mentor',
        resultTitle: 'AI 结果',
        thinking: 'AI 正在分析代码…',
        resultReady: '回答已就绪。',
        thinkingNote: '通常需要几秒钟。你可以停止。',
        stop: '停止',
        stopped: '已停止生成。',
        retryAction: '重试',
        close: '关闭',
        noCodeBlock: '无法解析模型回复中的修复后代码。说明在下方；请重试。',
        noChanges: '未发现错误——代码未改动。',
        changesFound: '改动：{count}',
        accept: '接受',
        reject: '拒绝',
        acceptAll: '全部接受',
        rejectAll: '全部拒绝',
        applySelected: '应用所选',
        acceptedCount: '已接受 {accepted}/{total}',
        linesLabel: '第 {from}–{to} 行',
        showFixedCode: '显示结果代码',
        copyCode: '复制代码',
        copiedCode: '已复制代码',
        copyFailedShort: '无法复制。',
        applyDone: '修复已应用到编辑器。',
        revertOriginal: '恢复原始代码',
        reverted: '已恢复原始代码。',
        aiErrorDefault: '无法获取模型回复。请重试。',
        aiAuthError: 'DSH 会话未通过身份验证——请重新加载页面。',
        aiIncomplete: '模型响应结束时没有完成信号。请重试。',
        aiFormatUnclear: '无法安全解析模型响应：标记不明确或缺失。仅显示说明；未应用任何改动。',
        emptyCodeError: '请先在编辑器中粘贴一些代码。',
        tooLargeFile: '文件超过 80,000 个字符——请将其拆分为多个部分。',
        fileReadError: '无法读取文件。',
        insertBefore: '插入到第 {n} 行之前',
        disclaimer: 'AI 可能会出错。请检查改动并运行测试。',
        staleResult: '请求后代码已发生变化。应用改动前请重新运行检查。',
        modeLabel: '工作模式',
        modeCode: '检查片段',
        modeProject: '检查文件',
        modeHintCode: '粘贴代码或打开文件进行检查。',
        modeHintProject: '你的项目保持不变。',
        auditTitle: '新建审计',
        historyAll: '所有项目',
        historyCurrent: '仅此项目',
        historyNoMatches: '此项目暂无报告。',
        differentProject: '报告属于“{report}”。表单设置为“{form}”。评分和复制针对当前打开的报告。',
        expandReading: '展开报告',
        closeReading: '返回表单',
        scanDetails: '扫描限制 · {count}',
        editorLanguage: '语言',
        ordinaryAverage: '平均分不含自评',
        historyScopeLabel: '历史 · {project}',
        nameCollision: '多个项目使用同一名称“{project}”。评分前请打开“所有项目”并核对报告。',
        auditProject: '项目',
        auditPathLabel: '项目文件夹',
        auditPathPlaceholder: '例如 C:\\Projects\\MyApp',
        auditAddPath: '添加文件夹',
        auditPathInvalid: '请输入文件夹的绝对路径，例如 C:\\Projects\\MyApp。',
        auditProjectMissing: '{name} —— 未找到文件夹',
        auditProjectsLoading: '正在加载项目…',
        auditProjectsError: '无法加载项目列表。',
        auditNoProjects: '暂无可用项目：请在下方添加文件夹路径，或刷新列表。',
        auditFilesTitle: '要检查的文件',
        auditFilesHint: '选择要发送的文件。',
        auditFilesLoading: '正在读取项目文件…',
        auditFilesError: '无法读取项目文件。',
        auditFilesEmpty: '此项目中没有合适的源文件。',
        auditFilesSearch: '搜索路径…',
        auditSelectHint: '点击选择或取消选择文件，按住 Shift 点击可选择一段范围。仅影响当前可见的文件。',
        auditClearHint: '清除所有标记（包括隐藏项），并重置范围起点。',
        auditColFile: '文件',
        auditColSize: '行数 · 字符数',
        auditRangePartial: '已添加 {added} 个文件；{blocked} 个超出限制。',
        auditRangeStopped: '范围在“{path}”处停止：超出限制。已添加文件：{added}。',
        auditSelectAllPartial: '已选择 {selected}/{total} 个可见文件——其余超出限制。',
        auditFilesNothingFound: '未找到文件。',
        auditRootGroup: '根目录',
        auditSelectAll: '全选',
        auditClearSelection: '清除',
        auditSelected: '已选 {selected}/{total} · {chars}/{limit} 字符',
        auditLimit: '最多 {batches} 批',
        auditCharsNote: '字符数包含行号和批次标题，与实际发送给模型的内容一致。',
        auditLimitExceeded: '所选内容超出限制——请取消选择一些文件。',
        auditSelectExceeds: '在当前选择下，此文件超出限制。',
        auditSelectAllExceeds: '全部文件超出限制——请按文件夹或逐个选择。',
        auditHiddenSelected: '被筛选隐藏：{count} 个——未包含在请求中',
        auditSkippedDirs: '未检查扫描列表之外的目录：{dirs}。',
        auditContextTooSmall: '所选模型的上下文窗口太小，无法执行完整审计。请选择上下文窗口更大的模型。',
        auditPayloadTooLarge: '请求超过 512 KB。请选择较少的文件。',
        auditIncomplete: '流在未获得服务器确认的情况下结束。报告未保存。请重新运行审计。',
        auditGroupExceeds: '在当前选择下，文件夹“{dir}”超出限制。',
        auditGroupPartial: '文件夹“{dir}”：已添加 {added} 个文件；{blocked} 个超出限制。',
        auditFileMeta: '{lines} 行 · {chars} 字符',
        auditTruncated: '文件列表已达上限——部分文件未显示。',
        auditScanLimit: '扫描器上限：{files} 个文件，{chars} 个字符。',
        auditSkippedLarge: '未包含大文件（>400 KB）：{count} 个。',
        auditQuestion: '要检查什么？（可选）',
        auditQuestionPlaceholder: '例如：邮件同步、错误处理、安全性…',
        auditRun: '运行审计',
        auditRunning: '正在审计…',
        auditPreparing: '正在准备文件：{batches} 批…',
        auditBatch: '第 {index}/{total} 批',
        auditRetry: '正在重试第 {index}/{total} 批 · 第 {attempt}/{maxAttempts} 次尝试…',
        auditFilesInBatch: '本批文件：{files}',
        auditReportPhase: '正在合并批次结果…',
    auditReportSingle: '模型正在分析文件并撰写报告…',
    auditVerifyLabel: '复核严重问题',
    auditVerifyCost: '最多向所选模型额外发送 3 个请求；它可能会收到已选文件的额外片段。',
    auditVerifyHint: '不启用此模式时，仅运行程序化的链接和引文检查。未经验证的严重问题会保留在“需要检查”下。',
    auditPreliminary: '验证前的初步流。最终状态将在验证完成后显示。',
    auditVerifyLinks: '正在验证链接和引文…',
    auditVerifyReview: '复核 · 第 {group}/{groups} 组…',
    auditVerifySkipped: '未执行额外复核。',
    auditVerifyReasonNotEnabled: '未启用复核',
    auditVerifyReasonNoCandidates: '没有可复核的候选',
    auditVerifyReasonNoValid: '没有候选具有有效引用',
    auditVerifyReasonExtraction: '无法提取结构化候选',
    auditVerifyReasonStopped: '已被用户停止',
    auditVerifyReasonAttemptLimit: '已达到 3 次尝试上限',
    auditVerifyReasonBudget: '上下文空间不足',
    auditVerifyReasonFailed: '复核请求失败',
    auditVerifyReasonPartial: '复核响应仅被部分解析',
    auditVerifyDone: '复核完成。',
    auditEvidenceTitle: '证据检查',
    auditEvidenceOld: '未执行证据验证。下方是完整的原始报告。',
    auditEvidenceInvalid: '已保存的证据检查已损坏并被隐藏。仅显示安全的报告文本。',
    auditEvidenceCardError: '无法显示此假设卡片；其他数据已保留。',
    auditEvidenceCoverage: '文件：计划 {planned}，已发送 {sent}，已处理 {processed}。分区：已发送 {sentSections}，已处理 {processedSections}。',
    auditEvidenceHypotheses: '去重后的假设：{unique} · 合并的重复项：{duplicates}',
    auditEvidenceVerified: '已验证的严重假设：{verified}',
    auditEvidenceSevere: '严重假设：{totalSevere} · 已确认：{severe}。全部已确认：{verified}。',
    auditEvidencePartial: '复核未完成：{reason}。',
    auditEvidenceRequested: '请求的引用（快照中未确认）：',
    auditEvidenceReasonReviewNotRun: '未执行单独的审查轮次',
    auditEvidenceReasonMinor: '属于强制复核范围之外的局部问题',
    auditEvidenceReasonMissingContext: '缺少上下文',
    auditEvidenceReasonBudget: '超出上下文限制',
    auditEvidenceReasonLimit: '已达到尝试上限',
    auditEvidenceReasonStopped: '复核已被停止',
    auditEvidenceReasonFailed: '审查请求失败',
    auditEvidenceReasonNotAttempted: '该组未发送审查',
    auditEvidenceReasonNeedsCheck: '需要额外验证',
    auditEvidenceReasonConflicting: '审查返回了相互矛盾的结论',
    auditEvidenceReasonInvalidDecision: '审查结论无效',
    auditEvidenceReasonClaimChanged: '审查修改了原始论断',
    auditEvidenceReasonRefuteProof: '反驳缺少可验证的引用',
    auditEvidenceReasonRefuteInvalid: '反驳引用与传输的文本不匹配',
    auditEvidenceReasonConfirmReason: '确认缺少理由',
    auditEvidenceReasonConfirmWeakReason: '理由与论断或支持行无关联',
    auditEvidenceReasonConfirmUnresolvedMissing: '该论断仍有未解决的缺失数据缺口',
    auditEvidenceReasonRefuteWeakReason: '反证与论断或支持行无关联',
    auditEvidenceReasonRefuteUnresolvedMissing: '该论断仍有未解决的缺失数据缺口',
    auditEvidenceReasonConfirmChain: '论断缺少条件、动作或影响',
    auditEvidenceReasonConfirmGrounding: '引用的代码不足以证明该结论',
    auditEvidenceReasonConfirmInvalid: '确认引用与传输的文本不匹配',
    auditEvidenceReasonNotEnabled: '额外复核已禁用',
    auditEvidenceReasonReviewConfirmed: '经审查确认',
    auditEvidenceReasonReviewRefuted: '经审查驳回',
    auditEvidenceReasonReviewMissing: '审查响应未对此假设给出结论',
    auditEvidenceNoneConfirmed: '暂无已确认的严重问题；部分假设需要检查或更多上下文。',
    auditReviewRejected: '部分结论未通过证据核验',
    auditReviewIncomplete: '部分结论无法核验',
    checkCount: '检查次数',
    checkAvg: '平均分',
    checkLatest: '最新评分',
    checkUnrated: '未评分',
    checkScored: '已评分 · {count}',
    checkScope: '全部检查',
    checkSelf: '含自评',
    checkScores: '检查评分',
    studyHint: '暂无学习记录。请在“检查”中查看评分。',
    auditEvidenceQuestions: '未确认的问题',
    auditEvidenceMain: '已通过代码或运行确认',
    auditEvidenceCollapsed: '已驳回、无效引用、重复项和建议',
    auditEvidenceAttempts: '请求：{attempts} · 已回复：{answered} · 已采纳：{processed} · 未采纳：{rejected} · 未回复：{remaining} · 输入：{chars} 字符 · 时间：{seconds} 秒',
    auditEvidenceTokens: '提供商令牌：{tokens}',
    auditEvidenceBuilt: '验证来源：{mode}',
    auditEvidenceEmpty: '响应中未找到结构化候选。这并不意味着没有错误。',
    auditEvidenceEmptyList: '模型返回了空的候选列表：未声明严重假设。这并不意味着没有错误。',
    auditEvidenceMissingBlock: '模型未提供严重和重要假设的结构化区块。自动引文验证未针对它们运行；这并不意味着没有错误。',
    auditEvidenceParseBroken: '结构化候选仅被部分解析；这并不意味着没有错误。',
    auditEvidenceNoStructured: '没有结构化候选。这并不意味着没有错误。',
    auditEvidenceQuestionsEmpty: '没有假设需要检查或更多上下文。',
    auditEvidenceCollapsedEmpty: '没有被驳回的假设、无效引用、重复项或建议。',
    auditEvidenceHidden: '片段因可能是密钥而被隐藏。',
    auditEvidenceTruncated: '已存储的引文被截断。',
    auditEvidenceActual: '实际行',
    auditEvidenceOffered: '提交的引文',
    auditEvidenceProblem: '引用问题',
    auditEvidenceReviewerComment: '审查评论',
    auditEvidenceSeverityCritical: '致命',
    auditEvidenceSeverityMajor: '严重',
    auditEvidenceSeverityMinor: '轻微',
    auditEvidenceSeveritySuggestion: '建议',
    auditEvidenceParseError: '服务候选区块格式错误；已显示已验证部分，原始响应不会被当作空的问题列表。',
    auditEvidenceReasons: '原因和限制',
    auditEvidenceLocation: '文件',
    auditEvidenceCondition: '条件',
    auditEvidenceAction: '动作',
    auditEvidenceEffect: '影响',
    auditEvidenceCheck: '检查',
    auditEvidenceFix: '修复',
    auditEvidenceMissing: '需要',
    auditEvidenceReason: '原因',
    auditEvidenceRefs: '依据',
    auditEvidenceBatch: ' · 第 {batch} 批',
    auditEvidenceNoFix: '未提供修复：该问题尚未确认。',
    auditEvidenceDuplicateNote: '已合并的重复项：{count}',
    auditEvidenceStatusVerifiedCode: '已通过代码验证',
    auditEvidenceStatusReproduced: '已通过运行确认',
    auditEvidenceStatusNeedsCheck: '需要检查',
    auditEvidenceStatusMissingContext: '缺少上下文',
    auditEvidenceStatusRefuted: '已驳回',
    auditEvidenceStatusInvalid: '引用或引文无效',
    auditEvidenceStatusSuggestion: '建议',
    auditEvidenceReviewMode: '由同一模型重复分析',
    auditEvidenceProgrammaticMode: '程序化链接检查',
        auditReportTitle: '审计报告',
        auditDone: '报告已就绪。',
        auditStopped: '审计已停止。报告未保存。',
        auditError: '无法运行审计。请重试。',
        auditNeedProject: '请选择项目。',
        auditNeedFiles: '请至少选择一个文件。',
        auditDisclaimer: 'AI 可能会出错。报告不能替代测试和人工审查。',
        auditCopy: '复制报告',
        auditCopied: '已复制报告',
        auditStale: '下一次审计的设置已更改。',
        auditSaved: '报告已保存：{path}。',
        auditSavedScore: '已在检查历史中新增一条记录。',
        auditSaveError: '报告已就绪，但保存到历史失败：{message}',
        auditSelectFile: '选择文件 {path}',
        auditRunAgain: '重新运行',
        auditHistoryHint: '打开报告而不更改所选文件。',
        auditHistoryEmpty: '暂无已保存的审计。',
        auditHistoryLoading: '正在加载审计历史…',
        auditBlocked: '由于恢复冲突，历史目前只读。请备份报告、评分和日志，核对副本后刷新历史。',
        auditCorrupt: '日志已损坏。历史目前只读。请备份报告、评分和日志，在恢复前核对副本，并刷新历史。',
        auditDeferred: '保存或清理尚未完成。请刷新历史。',
        auditHistoryError: '无法加载审计历史。',
        auditHistoryDelete: '删除审计',
        auditHistoryDeleteConfirm: '从历史中删除该报告及其评分？',
        auditHistoryDeleteYes: '删除',
        auditHistoryDeleteNo: '取消',
        auditHistoryDeleted: '审计已删除。',
        auditHistoryDeleteError: '无法删除审计。',
        auditOpenError: '无法打开报告。',
        auditHistoryNoScore: '未评分',
        auditRateLabel: '导师评分',
        auditRateHint: '评分范围为 0 到 10 分，保存在“历史”中。说明来源不会替换单独的自评。',
        auditRatePlaceholder: '0–10',
        auditRateSave: '保存评分',
        auditRateSaving: '正在保存评分…',
        auditRateSaved: '评分已保存。',
        auditRateInvalid: '请输入 0 到 10 之间的数字。',
        auditRateError: '无法保存评分。',
        auditRateSourceLabel: '评分者',
        auditRateSourceMine: '我的评分',
        auditRateSourceExternal: '其他 AI 评分',
        auditRateSourceLegacy: '来源未说明（沿用原样）',
        auditRateSourceUnknown: '来源未指定（沿用原样）',
        auditRateReviewer: '审查者名称（可选）',
        auditRateReviewerPlaceholder: '例如 reviewer-name',
        auditRateReviewerInvalid: '审查者名称必须简短（最多 80 个字符）。',
        auditRateSelfKept: '自评 {score}/10 另行保存，不计入主要平均分。',
        auditClarifyAction: '说明作者和评分来源',
        auditClarifyTitle: '说明归属信息',
        auditClarifyHint: '仅通过“保存说明”才会保存更改。评分、日期和报告保持不变；更正来源不会替换单独的自评。',
        auditClarifyAuthor: '执行者',
        auditClarifyAuthorPlaceholder: 'deepseek、codex、claude、gemini 或其他标识符',
        auditClarifyChannel: '渠道',
        auditClarifyProvider: '提供商（可选）',
        auditClarifyModel: '模型（可选）',
        auditClarifySource: '评分来源',
        auditClarifySave: '保存说明',
        auditClarifySaving: '正在保存说明…',
        auditClarifyCancel: '取消',
        auditClarifySaved: '说明已保存。',
    auditClarifyError: '无法保存说明。',
    auditClarifySelfConflict: '此报告已有单独的自评。不能通过重新分类其他评分来覆盖它。',
        auditClarifyNoChanges: '没有需要保存的更改。',
        auditClarifyChanges: '将更改：',
        auditClarifyNone: '未指定',
        auditClarifyNoScoreSource: '评分后才可以说明评分来源。',
        auditClarifyAuthorInvalid: '请输入执行者标识符：最多 40 个字母、数字、点、连字符或下划线。',
        auditWhoChecked: '检查者',
        auditWhoRated: '评分者',
        auditMetaChannel: '渠道',
        auditMetaModel: '模型',
        auditMetaVersion: '版本',
        auditMetaAuthorship: '作者身份来源',
        auditMetaReviewer: '外部审查者',
        auditAuthorshipRuntime: '来自启动信息',
        auditAuthorshipManual: '手动',
        auditAuthorshipUnknown: '未知',
        auditExecutorUnknown: '未指定作者',
        auditExecutorOther: '其他执行者',
        auditExecutorDeepseek: 'DeepSeek',
        auditExecutorCodex: 'Codex',
        auditExecutorClaude: 'Claude',
        auditExecutorGemini: 'Gemini',
        auditChannelPlugin: 'Code Mentor 插件',
        auditChannelDshChat: 'DSH 聊天',
        auditChannelExternal: '外部审查',
        auditChannelUnknown: '未指定渠道',
        ratingSourceHuman: '用户评分',
        ratingSourceExternalAi: '其他 AI 评分',
        ratingSourceUserEntered: '来源未说明',
        ratingSourceSelf: '自评',
        ratingSourceUnknown: '来源未指定',
        auditCoverageSummary: '此前已检查 {audited}/{total} · 剩余 {remaining}',
        auditCoverageChanged: '审计后已更改：{count}',
        auditCoverageUnavailable: '覆盖范围图不可用：文件的审查状态未知——不会将文件标记为新增或已审计。',
        auditCoverageUnavailableConflict: '覆盖范围图不可用：由于冲突，数据恢复尚未完成。请检查原因并刷新覆盖范围。',
        auditCoverageUnavailableRead: '覆盖范围图不可用：无法读取已存储的报告或覆盖范围图。',
        auditStatusNew: '未审计',
        auditStatusAudited: '已审计',
        auditStatusChanged: '已更改',
        auditStatusUnknown: '状态未知',
        auditFileAuditedAt: '上次审计：{date}',
        auditFilterAll: '全部 · {count}',
        auditFilterRemaining: '剩余 · {count}',
        auditFilterChanged: '已更改 · {count}',
        auditFilterAudited: '已审计 · {count}',
        auditSelectAllHint: '选择当前筛选和搜索中可见的文件。',
        auditGroupCount: '{dir} · 已选 {selected}/{total}',
        auditLimitBlocked: '超出限制：{count} 个文件 · {chars} 个字符',
        auditLimitBlockedOne: '超出限制：{count} 个文件 · {chars} 个字符',
        auditLimitBlockedFew: '超出限制：{count} 个文件 · {chars} 个字符',
        auditLimitBlockedMany: '超出限制：{count} 个文件 · {chars} 个字符',
        auditGroupPartialOne: '文件夹“{dir}”：已添加 {added} 个文件；{count} 个文件超出限制。',
        auditGroupPartialFew: '文件夹“{dir}”：已添加 {added} 个文件；{count} 个文件超出限制。',
        auditGroupPartialMany: '文件夹“{dir}”：已添加 {added} 个文件；{count} 个文件超出限制。',
        auditRangeBlockedOne: '超出限制：{count} 个文件。',
        auditRangeBlockedFew: '超出限制：{count} 个文件。',
        auditRangeBlockedMany: '超出限制：{count} 个文件。',
        auditEmptyMerged: '所选片段合并后为空代码：编辑器未改动，此结果无法应用或复制。',
        auditDepthLimited: '扫描深度受限（{limit}）：未检查更深的目录——{dirs}。',
        auditReadErrors: '无法读取的目录：{count} 个 · {paths}。',
        auditSkippedUnreadable: '无法读取的文件：{count} 个 · {paths}。',
        auditSkippedUnreadableCount: '无法读取的文件：{count} 个。',
        auditSkippedBinary: '未包含二进制文件：{count} 个。',
        auditSkippedEmpty: '未包含空文件：{count} 个。',
        auditScanExplanation: '插件会在本地读取符合条件的文件以生成列表和覆盖范围。模型只接收任务以及当前筛选下可见的已选文件。',
        auditSuccessRemaining: '已发送的文件已清除。筛选范围外仍有 {count} 个文件处于选中状态——它们不在本次请求中。',
        auditStoppedUnknown: '审计已停止。如果保存已经开始，请检查历史：报告可能已保存。',
        auditConnectionLost: '连接已断开。请检查历史：报告可能已保存。',
        auditHistoryRefresh: '刷新历史',
        auditDeleteCoverageWarn: '报告已删除，但无法清除覆盖范围图。',
        auditDeleteDashboardWarn: '报告已删除，但仪表板更新失败：{message}',
        auditDeleteDashboardWarnGeneric: '报告已删除，但仪表板更新失败。',
        auditDeleteCleanupPending: '报告已删除，但临时文件尚未移除。请重试清理。',
        auditRetryCleanup: '重试清理',
        auditCleanupRetried: '临时文件清理完成。',
        auditCleanupRetryError: '无法完成清理。请检查历史并重试。',
        auditCoverageRefresh: '刷新覆盖范围',
        auditPartialTitle: '部分结果 · 未生成最终报告',
        auditPartialNote: '下方显示中间回复。它们未保存到历史或覆盖范围，文件标记已保留。',
        auditPartialBatch: '第 {index}/{total} 批',
        auditPartialFailed: '停在第 {index}/{total} 批',
        auditPartialCopyAll: '复制全部回复',
        auditPartialCopied: '已复制回复',
        auditReportFiles: '已发送文件：{count}',
        auditReportFindings: '转到问题列表',
        auditReportRate: '评分',
        auditReportMetaFiles: '审查中的文件：{count}',
        auditReportNoFindings: '未找到问题部分——正在显示完整报告。',
        auditReportFull: '完整文档',
        auditReportCoverage: '覆盖范围图',
        auditUnclearCodePrefix: '仍需检查：',
        auditLinkNotFound: '无法从历史打开报告。',
        nextLimitationsTitle: '检查限制：{topic}',
        nextLimitationsText: '在“{topic}”之后，一些问题仍未检查：“{unclear}”。这些是代码审计的限制，而非学习缺口。',
        nextAuditTitle: '继续审计：{topic}',
        nextAuditOpenReport: '打开报告',
        nextAuditContinue: '继续审计',
        nextAuditHistory: '打开项目历史',
        kpiMentorScored: '{scored}/{total} 次会话 · 含自评',
        noScoreShort: '未评分',
        auditConfirmTitle: '删除报告',
        auditConfirmUnlinked: '未找到关联的评分。评分将保留在历史中。',
        auditConfirmAmbiguous: '找到多条可能的评分记录——删除报告不会影响它们。',
        auditConfirmWithScore: '删除该报告及其 {score}/10 的评分？',
        auditConfirmNoScore: '删除该报告（无评分）？',
        auditVerifiedByContent: '按内容',
        auditVerifiedByDate: '按日期',
        auditSavedSource: '已保存的报告',
        auditNewSource: '新报告',
        auditGoToReport: '转到报告',
        auditPartialMemo: '第 {index}/{total} 批的回答：{files}',
        auditPartialCopy: '复制回答',
        auditHistoryDeleteConfirmTitle: '确认删除',
        auditLinkAmbiguous: '报告与评分的关联不明确——已打开项目历史，请手动选择报告。',
        auditLinkConflict: '报告与评分的关联存在冲突——已打开项目历史，请手动选择报告。',
        auditLinkMissing: '在项目历史中未找到该报告——已打开历史，请刷新列表。',
        auditConfirmConflict: '报告与评分的关联存在冲突。有争议的评分将保留在历史中。',
        auditDisputedPreserved: '有争议的评分已保留在历史中。',
        auditVersionChanged: '报告或历史已更改。列表已刷新——请再次确认操作。',
        auditDocumentNotReady: '报告已就绪，但记录尚未确认。请刷新历史。',
        auditWarningFinalizePending: '报告已保存，但历史记录尚未确认。请刷新历史。',
        auditWarningCleanupPending: '报告已保存，但临时文件尚未移除。请重试刷新历史。',
        auditWarningDashboard: '报告已保存，但无法更新仪表板。请重建仪表板。',
        auditWarningCoverage: '报告已保存，但无法更新已验证文件图。请刷新覆盖范围。',
        auditWarningSave: '报告已就绪，但无法保存到历史。请重试。',
        auditWarningOther: '部分保存步骤尚未完成——请刷新历史或重试操作。',
        auditDashboardWarning: '报告已保存，但仪表板更新失败：{message}',
        auditDashboardRebuilt: '仪表板已重建。',
        auditRebuildDashboard: '重建仪表板',
        auditDashboardRebuildError: '无法重建仪表板。',
        auditCoverageCorrupt: '覆盖范围文件已损坏——图不可用。',
        auditCoverageRecovered: '覆盖范围图已在故障后恢复。',
        auditGroupStateAll: '整个文件夹已选中',
        auditGroupStatePartial: '文件夹部分已选中',
        auditGroupStateNone: '未选择任何内容',
        auditLinkNone: '无关联评分',
        auditLinkAmbiguousShort: '关联不明确',
        auditLinkConflictShort: '关联冲突',
        auditStorageBusy: '存储正忙或正在恢复——请稍后重试。',
        auditReportFileRanges: '{path} · 第 {ranges} 行',
      },
    };

    const CSS = `
      .cm-root{--cm-text-success:color-mix(in srgb,var(--dsw-alias-state-success-primary) 50%,var(--dsw-alias-label-primary));--cm-text-warn:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 50%,var(--dsw-alias-label-primary));--cm-text-error:color-mix(in srgb,var(--dsw-alias-state-error-primary) 35%,var(--dsw-alias-label-primary));height:100%;min-height:100%;overflow-y:auto;overflow-x:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:1.45;-webkit-font-smoothing:antialiased;}
      .cm-root *{box-sizing:border-box;}
      .cm-shell{max-width:1180px;margin:0 auto;padding:22px 28px 44px;}
      .cm-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-bottom:18px;}
      .cm-brand{display:flex;align-items:center;gap:12px;min-width:0;}
      .cm-logo{width:40px;height:40px;border-radius:11px;display:inline-flex;align-items:center;justify-content:center;flex:none;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);}
      .cm-title{margin:0;font-size:22px;line-height:1.15;font-weight:650;letter-spacing:-.01em;}
      .cm-subtitle{margin:3px 0 0;font-size:12px;color:var(--dsw-alias-label-secondary);}
      .cm-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
      .cm-select-wrap{display:inline-flex;}
      .cm-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;}
      .cm-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:36px;padding:8px 14px;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;font-weight:550;line-height:1.2;cursor:pointer;white-space:nowrap;transition:background .15s ease,border-color .15s ease,filter .15s ease,opacity .15s ease;}
      @media (hover:hover) and (pointer:fine){.cm-btn:hover{filter:brightness(1.08);} .cm-btn-primary:hover{filter:brightness(1.14);}}
      .cm-btn:disabled{opacity:.55;cursor:default;filter:none;}
      .cm-btn-primary{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);}
      .cm-btn-ghost{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l1);}
      @media (hover:hover) and (pointer:fine){.cm-btn-ghost:hover{background:var(--dsw-alias-bg-layer-2);}}
      .cm-btn-ghost>svg,.cm-editor-toolbar .cm-btn>svg,.cm-actions .cm-btn:not(.cm-btn-primary)>svg{color:var(--dsw-alias-brand-primary);}
      .cm-icon-btn{width:36px;height:36px;display:inline-flex;align-items:center;justify-content:center;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none;}
      @media (hover:hover) and (pointer:fine){.cm-icon-btn:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);}}
      .cm-icon-btn:disabled{opacity:.55;cursor:default;}
      .cm-select{height:36px;padding:0 12px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;cursor:pointer;max-width:200px;}
      .cm-select:disabled{opacity:.6;cursor:default;}
      .cm-root :focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
      .cm-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:14px;padding:18px 20px;}
      .cm-next{display:flex;align-items:center;justify-content:space-between;gap:22px;margin-bottom:14px;padding:20px 22px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-layer-1));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 26%,var(--dsw-alias-border-l1));}
      .cm-next-main{min-width:0;}
      .cm-eyebrow{display:flex;align-items:center;gap:6px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;font-weight:650;color:var(--dsw-alias-brand-primary);}
      .cm-next-title{margin:6px 0 0;font-size:20px;line-height:1.25;font-weight:650;letter-spacing:-.01em;overflow-wrap:anywhere;}
      .cm-next-desc{margin:6px 0 0;font-size:12.5px;color:var(--dsw-alias-label-secondary);max-width:720px;overflow-wrap:anywhere;}
      .cm-next-actions{display:flex;flex-direction:column;align-items:stretch;gap:8px;flex:none;min-width:166px;}
      .cm-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;}
      .cm-chips-left{margin-top:6px;}
      .cm-chip{display:inline-flex;align-items:center;max-width:100%;padding:2px 8px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);font-size:10.5px;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
      .cm-chip-warn{color:var(--cm-text-warn);white-space:normal;overflow-wrap:anywhere;}
      .cm-root{--cm-check-accent:color-mix(in srgb,#5280ec 70%,var(--dsw-alias-label-primary));}
      .cm-shell{container:cm-panel / inline-size;}
      .cm-check-grid{margin-bottom:14px;grid-template-columns:minmax(0,1.25fr) minmax(410px,1fr);}
      .cm-check-grid .cm-checks{margin:0;}
      .cm-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:14px;}
      .cm-metric{--accent:var(--dsw-alias-brand-primary);display:flex;flex-direction:column;gap:4px;min-width:0;padding:15px 18px;border:1px solid var(--dsw-alias-border-l1);border-top:2px solid var(--accent);border-radius:12px;background:var(--dsw-alias-bg-layer-1);background-image:linear-gradient(135deg,color-mix(in srgb,var(--accent) 10%,transparent),transparent 80%);}
      .cm-metric:nth-child(2){--accent:var(--cm-check-accent);}
      .cm-metric:nth-child(3){--accent:var(--cm-text-success);}
      .cm-metric:nth-child(4){--accent:var(--cm-text-warn,#d69735);}
      .cm-metric-label{font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
      .cm-metric-value{margin-top:2px;font-size:26px;line-height:1.15;font-weight:650;letter-spacing:-.01em;font-variant-numeric:tabular-nums;white-space:nowrap;}
      .cm-metric-unit{font-size:11px;font-weight:500;color:var(--dsw-alias-label-secondary);margin-left:4px;letter-spacing:0;}
      .cm-metric-note{font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
      .cm-view-tabs{margin-bottom:14px;}
      .cm-check-row{align-items:start;}
      .cm-check-actions{margin-top:8px;}
      .cm-tone-mentor{color:var(--dsw-alias-brand-primary);}
      .cm-tone-learner{color:var(--cm-text-success);}
      .cm-tone-due{color:var(--cm-text-warn);}
      .cm-grid{display:grid;gap:14px;align-items:start;}
      .cm-grid:where(:not(.cm-check-grid)){display:grid;grid-template-columns:minmax(0,1.58fr) minmax(280px,1fr);gap:14px;align-items:start;}
      .cm-col{display:flex;flex-direction:column;gap:14px;min-width:0;}
      .cm-chart{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:14px;padding:16px 20px 10px;min-width:0;}
      .cm-chart-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;}
      .cm-h2{margin:0;font-size:14.5px;font-weight:650;line-height:1.3;}
      .cm-sub{margin:3px 0 0;font-size:11.5px;color:var(--dsw-alias-label-secondary);}
      .cm-legend{display:flex;gap:14px;flex-wrap:wrap;font-size:11px;color:var(--dsw-alias-label-secondary);padding-top:2px;}
      .cm-legend-item{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;}
      .cm-legend-dot{width:7px;height:7px;border-radius:50%;display:inline-block;}
      .cm-chart-hover{min-height:18px;margin-top:9px;font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums;}
      .cm-check-grid .cm-chart-hover{white-space:normal;overflow-wrap:anywhere;height:3em;overflow:auto;}
      .cm-chart-hover strong{color:var(--dsw-alias-label-primary);font-weight:600;}
      .cm-chart-svg{display:block;width:100%;height:auto;margin-top:2px;overflow:visible;}
      .cm-chart-svg text{font-family:inherit;}
      .cm-axis-text{fill:var(--dsw-alias-label-secondary);font-size:12px;font-variant-numeric:tabular-nums;}
      .cm-hit:focus{outline:none;stroke:var(--dsw-alias-brand-primary);stroke-width:2;}
      @media (max-width:1100px){.cm-xlabel:nth-child(even){display:none;}.cm-check-grid .cm-xlabel{display:block;}}
      .cm-unrated-list{display:grid;gap:6px;margin:8px 0;padding:0;list-style:none;}
      .cm-unrated-list li{padding:6px 8px;border-radius:6px;font-size:12px;overflow-wrap:anywhere;}
      .cm-unrated-list li:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);}
      .cm-chart-empty{display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary);font-size:12px;text-align:center;}
      .cm-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:8px;}
      .cm-count{display:inline-flex;min-width:24px;height:22px;padding:0 7px;align-items:center;justify-content:center;border-radius:11px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);font-size:11px;font-weight:600;color:var(--cm-text-warn);font-variant-numeric:tabular-nums;}
      .cm-empty-line{margin:8px 0 2px;font-size:12px;color:var(--dsw-alias-label-secondary);}
      .cm-rowbtn{display:flex;align-items:center;gap:10px;width:100%;padding:9px 6px;margin:0 -6px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;}
      @media (hover:hover) and (pointer:fine){.cm-rowbtn:hover{background:var(--dsw-alias-bg-layer-2);}}
      .cm-rowbtn:disabled{opacity:.55;cursor:default;}
      .cm-rowbtn:disabled:hover{background:transparent;}
      .cm-due-date{flex:none;width:72px;display:flex;flex-direction:column;gap:1px;}
      .cm-due-date strong{font-size:12px;font-weight:650;color:var(--dsw-alias-label-primary);}
      .cm-due-date small{font-size:10px;color:var(--dsw-alias-label-secondary);}
      .cm-due-date.is-overdue strong,.cm-due-date.is-overdue small{color:var(--cm-text-error);}
      .cm-due-date.is-today strong{color:var(--cm-text-warn);}
      .cm-row-main{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px;}
      .cm-row-title{font-size:12.5px;font-weight:600;line-height:1.35;overflow-wrap:anywhere;}
      .cm-row-meta{font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
      .cm-row-arrow{flex:none;color:var(--dsw-alias-label-secondary);opacity:.75;}
      .cm-weak-top{display:flex;align-items:baseline;justify-content:space-between;gap:10px;}
      .cm-weak-score{font-size:11.5px;font-weight:650;color:var(--dsw-alias-label-primary);flex:none;font-variant-numeric:tabular-nums;}
      .cm-weak-meta{font-size:11px;color:var(--dsw-alias-label-secondary);}
      .cm-bar{height:5px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);overflow:hidden;margin-top:7px;width:100%;}
      .cm-bar-fill{display:block;height:100%;border-radius:inherit;background:var(--cm-text-warn);}
      .cm-more{margin:4px 0 0;font-size:11px;color:var(--dsw-alias-label-secondary);}
      .cm-recent{padding-bottom:10px;}
      .cm-recent-row{display:grid;grid-template-columns:86px minmax(0,1fr) auto;gap:12px;align-items:start;padding:11px 0;border-top:1px solid var(--dsw-alias-border-l1);}
      .cm-recent-row:first-child{border-top:0;margin-top:2px;}
      .cm-kind{display:inline-flex;align-items:center;justify-content:center;height:22px;padding:0 8px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);font-size:10px;font-weight:600;line-height:1;white-space:nowrap;color:var(--dsw-alias-label-secondary);width:max-content;max-width:100%;}
      .cm-kind-lesson,.cm-kind-explanation,.cm-kind-code_review,.cm-kind-review{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 11%,var(--dsw-alias-bg-layer-2));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 30%,var(--dsw-alias-border-l1));}
      .cm-kind-quiz,.cm-kind-improvement{color:var(--cm-text-success);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,var(--dsw-alias-bg-layer-2));border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 30%,var(--dsw-alias-border-l1));}
      .cm-kind-audit{color:var(--cm-text-warn);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 13%,var(--dsw-alias-bg-layer-2));border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 32%,var(--dsw-alias-border-l1));}
      .cm-recent-topic{font-size:12.5px;font-weight:600;line-height:1.35;overflow-wrap:anywhere;}
      .cm-recent-meta{margin-top:2px;font-size:11px;color:var(--dsw-alias-label-secondary);}
      .cm-scores{display:flex;gap:16px;text-align:right;flex:none;}
      .cm-score{display:flex;flex-direction:column;align-items:flex-end;gap:1px;min-width:44px;}
      .cm-score-label{font-size:9.5px;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);font-weight:600;white-space:nowrap;}
      .cm-score-value{font-size:14px;font-weight:650;line-height:1.2;font-variant-numeric:tabular-nums;white-space:nowrap;}
      .cm-score-max{font-size:9.5px;font-weight:500;color:var(--dsw-alias-label-secondary);margin-left:1px;}
      .cm-score-note{font-size:9.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;}
      .cm-more-btn{display:flex;align-items:center;justify-content:center;width:100%;margin-top:6px;min-height:36px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer;}
      @media (hover:hover) and (pointer:fine){.cm-more-btn:hover{color:var(--dsw-alias-label-primary);}}
      .cm-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:260px;text-align:center;}
      .cm-state-row{flex-direction:row;gap:10px;min-height:120px;}
      .cm-state-title{margin:0;font-size:17px;font-weight:650;}
      .cm-state-text{margin:0;max-width:460px;font-size:12.5px;color:var(--dsw-alias-label-secondary);}
      .cm-state-icon{width:44px;height:44px;border-radius:12px;display:inline-flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-2);color:var(--cm-text-error);}
      .cm-spinner{width:22px;height:22px;border-radius:50%;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-brand-primary);animation:cm-spin .9s linear infinite;flex:none;}
      .cm-spin{animation:cm-spin .9s linear infinite;}
      @keyframes cm-spin{to{transform:rotate(360deg)}}
      @media (prefers-reduced-motion:reduce){.cm-spin,.cm-spinner{animation:none;}}
      .cm-banner{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:11px 14px;border-radius:11px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);margin-bottom:14px;}
      .cm-banner-error{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,var(--dsw-alias-border-l1));}
      .cm-banner-warn{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 40%,var(--dsw-alias-border-l1));}
      .cm-banner-info{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,var(--dsw-alias-border-l1));}
      .cm-banner-main{display:flex;gap:9px;align-items:flex-start;min-width:0;flex:1 1 300px;}
      .cm-banner-main>svg{flex:none;margin-top:1px;color:var(--cm-text-warn);}
      .cm-banner-error .cm-banner-main>svg{color:var(--cm-text-error);}
      .cm-banner-info .cm-banner-main>svg{color:var(--dsw-alias-brand-primary);}
      .cm-banner-main strong{font-size:12.5px;font-weight:600;}
      .cm-banner-text{margin:3px 0 0;font-size:11.5px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
      .cm-banner-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;flex:none;}
      .cm-copy-box{display:block;width:100%;margin-top:8px;box-sizing:border-box;padding:8px 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:11.5px;line-height:1.45;resize:vertical;min-height:74px;}
      .cm-empty{display:flex;flex-direction:column;align-items:center;text-align:center;padding:34px 28px 18px;margin-top:4px;}
      .cm-empty-icon{width:52px;height:52px;border-radius:14px;display:inline-flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-brand-primary);}
      .cm-empty-title{margin:14px 0 0;font-size:18px;font-weight:650;letter-spacing:-.01em;}
      .cm-empty-text{margin:8px 0 0;max-width:560px;font-size:12.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);}
      .cm-empty-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:16px;}
      .cm-empty-hint{margin:14px 0 0;font-size:11px;color:var(--dsw-alias-label-secondary);}
      @media (max-width:1100px){
        .cm-grid{grid-template-columns:1fr;}
      }
      @media (max-width:780px){
        .cm-shell{padding:16px 14px 32px;}
        .cm-metrics{grid-template-columns:repeat(2,minmax(0,1fr));row-gap:14px;}
        .cm-next{flex-direction:column;align-items:stretch;}
        .cm-next-actions{flex-direction:row;flex-wrap:wrap;}
        .cm-recent-row{grid-template-columns:minmax(0,1fr) auto;}
        .cm-kind{grid-column:1 / -1;}
        .cm-scores{gap:10px;}
      }
      @media (max-width:520px){
        .cm-metrics{grid-template-columns:1fr;row-gap:12px;}
        .cm-recent-row{grid-template-columns:1fr;}
        .cm-scores{justify-content:flex-start;text-align:left;}
        .cm-score{align-items:flex-start;}
      }
      .cm-tabs{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:10px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);}
      .cm-tab{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:600;line-height:1.2;padding:8px 13px;border-radius:8px;cursor:pointer;white-space:nowrap;}
      @media (hover:hover) and (pointer:fine){.cm-tab:hover{color:var(--dsw-alias-brand-primary);}}
      .cm-tab.is-active{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 42%,var(--dsw-alias-border-l1));}
      .cm-work{display:grid;grid-template-columns:minmax(0,1.24fr) minmax(340px,.92fr);gap:14px;align-items:start;}
      .cm-work-solo{grid-template-columns:minmax(0,1fr);}
      .cm-editor-card{padding:0;overflow:hidden;min-width:0;}
      .cm-editor-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:11px 14px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);}
      .cm-editor-toolbar-title{font-size:12px;font-weight:650;letter-spacing:.02em;margin-right:2px;}
      .cm-toolbar-spacer{flex:1;}
      .cm-editor-toolbar .cm-btn{min-height:30px;padding:6px 10px;font-size:11.5px;}
      .cm-editor-toolbar .cm-select{height:30px;padding:0 8px;font-size:11.5px;max-width:136px;}
      .cm-editor-wrap{display:flex;height:clamp(320px,46vh,580px);background:var(--dsw-alias-bg-layer-2);min-width:0;}
      .cm-gutter{margin:0;padding:12px 10px 12px 12px;min-width:46px;text-align:right;color:var(--dsw-alias-label-secondary);font:12px/1.65 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;user-select:none;overflow:hidden;white-space:pre;opacity:.75;border-right:1px solid var(--dsw-alias-border-l1);}
      .cm-code-input{flex:1;min-width:0;height:100%;margin:0;padding:12px 14px;border:0;outline:0;resize:none;background:transparent;color:var(--dsw-alias-label-primary);font:12px/1.65 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;tab-size:4;white-space:pre;overflow:auto;caret-color:var(--dsw-alias-brand-primary);}
      .cm-code-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.85;}
      .cm-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 14px;border-top:1px solid var(--dsw-alias-border-l1);}
      .cm-actions .cm-btn{padding:8px 12px;}
      .cm-action-note{width:100%;margin:2px 0 0;font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);}
      .cm-result{padding:0;overflow:hidden;min-width:0;}
      .cm-result-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:14px 16px;border-bottom:1px solid var(--dsw-alias-border-l1);}
      .cm-result-body{padding:14px 16px;display:flex;flex-direction:column;gap:12px;min-width:0;}
      .cm-result .cm-icon-btn{width:30px;height:30px;border-radius:8px;}
      .cm-result-status{display:flex;align-items:flex-start;gap:10px;font-size:12px;color:var(--dsw-alias-label-secondary);}
      .cm-result-status strong{display:block;font-size:12.5px;color:var(--dsw-alias-label-primary);font-weight:600;margin-bottom:2px;}
      .cm-result-status .cm-spinner{width:16px;height:16px;margin-top:2px;}
      .cm-answer{margin:0;font:inherit;font-size:12.5px;line-height:1.58;color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere;}
      .cm-stream{margin:0;max-height:380px;overflow:auto;padding:10px 12px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font:11.5px/1.55 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;white-space:pre-wrap;overflow-wrap:anywhere;}
      .cm-change-list{display:flex;flex-direction:column;gap:8px;min-width:0;}
      .cm-change-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}
      .cm-change-count{font-size:11.5px;font-weight:600;color:var(--dsw-alias-label-primary);}
      .cm-change-bar-actions{display:flex;gap:6px;flex-wrap:wrap;}
      .cm-mini-btn{appearance:none;min-height:26px;padding:4px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font:inherit;font-size:10.5px;font-weight:600;line-height:1.2;cursor:pointer;white-space:nowrap;}
      @media (hover:hover) and (pointer:fine){.cm-mini-btn:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2);}}
      .cm-mini-btn:disabled{opacity:.5;cursor:default;}
      .cm-hunk{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;overflow:hidden;min-width:0;}
      .cm-hunk-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:7px 9px;background:var(--dsw-alias-bg-layer-2);font-size:11px;color:var(--dsw-alias-label-secondary);}
      .cm-hunk-actions{display:flex;gap:4px;}
      .cm-hunk-btn{appearance:none;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:10.5px;font-weight:650;line-height:1.2;padding:4px 8px;border-radius:6px;cursor:pointer;}
      .cm-hunk-btn:disabled{opacity:.5;cursor:default;}
      .cm-hunk-btn.is-accept{color:var(--cm-text-success);}
      .cm-hunk-btn.is-reject{color:var(--cm-text-error);}
      .cm-hunk-btn.is-on{background:var(--dsw-alias-bg-base);border-color:var(--dsw-alias-border-l2);}
      .cm-diff{overflow:auto;background:var(--dsw-alias-bg-layer-1);font:11.5px/1.55 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;}
      .cm-diff-line{display:flex;gap:8px;padding:1px 10px;white-space:pre;min-width:max-content;}
      .cm-diff-del{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 13%,transparent);}
      .cm-diff-add{background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);}
      .cm-diff-ln{width:32px;flex:none;text-align:right;color:var(--dsw-alias-label-secondary);user-select:none;opacity:.85;}
      .cm-diff-sign{width:12px;flex:none;color:var(--dsw-alias-label-secondary);}
      .cm-diff-del .cm-diff-sign{color:var(--cm-text-error);}
      .cm-diff-add .cm-diff-sign{color:var(--cm-text-success);}
      .cm-details summary{cursor:pointer;color:var(--dsw-alias-label-secondary);font-size:11.5px;font-weight:600;padding:3px 0;}
      @media (hover:hover) and (pointer:fine){.cm-details summary:hover{color:var(--dsw-alias-label-primary);}}
      .cm-pre{margin:6px 0 0;max-height:300px;overflow:auto;padding:10px 12px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font:11.5px/1.55 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;white-space:pre;}
      .cm-result-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
      .cm-result-actions .cm-btn{min-height:32px;padding:7px 11px;font-size:11.5px;}
      .cm-note{margin:0;font-size:10.5px;line-height:1.45;color:var(--dsw-alias-label-secondary);}
      .cm-toast{padding:9px 12px;border-radius:9px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-success-primary) 40%,var(--dsw-alias-border-l1));background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:11.5px;margin-bottom:12px;}
      @media (max-width:1150px){
        .cm-work{grid-template-columns:1fr;}
        .cm-editor-wrap{height:360px;}
      }
      @media (max-width:780px){
        .cm-editor-wrap{height:320px;}
        .cm-result-head{padding:12px;}
        .cm-result-body{padding:12px;}
        .cm-toolbar-spacer{display:none;}
        .cm-tab{padding:7px 10px;}
      }
      .cm-panel-modes{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;}
      .cm-mode-tabs{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:11px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);}
      .cm-mode-btn{appearance:none;display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;font-weight:600;line-height:1.2;padding:8px 12px;border-radius:8px;cursor:pointer;white-space:nowrap;}
      @media (hover:hover) and (pointer:fine){.cm-mode-btn:hover{color:var(--dsw-alias-brand-primary);}}
      .cm-mode-btn.is-active{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,var(--dsw-alias-bg-layer-2));color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,var(--dsw-alias-border-l1));}
      .cm-mode-btn.is-active svg{color:var(--dsw-alias-brand-primary);}
      .cm-mode-btn:disabled{opacity:.55;cursor:default;}
      .cm-mode-hint{margin:0;font-size:11px;color:var(--dsw-alias-label-secondary);}
      .cm-audit-form{display:flex;flex-direction:column;gap:12px;min-width:0;}
      .cm-audit-top{display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap;}
      .cm-audit-custom{flex:0 0 auto;width:100%;}
      .cm-audit-path-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
      .cm-input{flex:1 1 240px;min-width:0;height:36px;padding:0 11px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;outline:0;}
      .cm-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.85;}
      .cm-input:focus{border-color:var(--dsw-alias-brand-primary);}
      .cm-input:disabled{opacity:.65;cursor:default;}
      .cm-audit-field{display:flex;flex-direction:column;gap:5px;min-width:0;flex:0 0 auto;}
      .cm-audit-top .cm-audit-field{flex:1 1 220px;}
      .cm-audit-label{display:flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;color:var(--dsw-alias-label-primary);}
      .cm-audit-sub{font-size:11px;color:var(--dsw-alias-label-secondary);line-height:1.45;margin:0;}
      .cm-model-settings{display:flex;flex-direction:column;gap:8px;padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-2);min-width:0;}
      .cm-model-settings.is-collapsed{gap:6px;padding:8px 11px;}
      .cm-model-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
      .cm-model-heading{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;}
      .cm-model-head-actions{display:flex;align-items:center;gap:6px;margin-left:auto;flex:none;}
      .cm-model-toggle{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;}
.cm-model-status{font-size:12px;color:var(--dsw-alias-label-secondary);}
.cm-model-compact{margin:0;font-size:12px;line-height:1.45;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
      .cm-model-compact strong{color:var(--dsw-alias-label-primary);}
      .cm-model-compact.is-warning{color:var(--cm-text-warn);}
      .cm-model-status.is-error{color:var(--cm-text-error);}
      .cm-model-controls{display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap;min-width:0;}
      .cm-model-field{display:flex;flex-direction:column;gap:5px;min-width:0;flex:1 1 150px;}
.cm-model-field .cm-select{height:32px;max-width:100%;width:100%;font-size:12px;}
.cm-model-static{min-height:32px;display:flex;align-items:center;padding:0 10px;border-radius:9px;border:1px dashed var(--dsw-alias-border-l1);font-size:12px;color:var(--dsw-alias-label-secondary);}
.cm-model-effective{margin:0;font-size:12px;line-height:1.45;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
      .cm-model-effective strong{color:var(--dsw-alias-label-primary);}
      .cm-model-effective.is-warning{color:var(--cm-text-warn);}
      .cm-model-run{overflow-wrap:anywhere;}
      .cm-audit-files{container-type:inline-size;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 22%,var(--dsw-alias-border-l1));border-top:2px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-border-l1));border-radius:12px;background:var(--dsw-alias-bg-layer-2);padding:10px 11px;min-width:0;}
      .cm-audit-files-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;flex-wrap:wrap;}
      .cm-audit-files-actions{display:flex;gap:6px;flex-wrap:wrap;}
      .cm-audit-groups{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;}
      .cm-audit-group{appearance:none;min-height:26px;padding:4px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:10.5px;font-weight:600;line-height:1.2;cursor:pointer;white-space:nowrap;}
      @media (hover:hover) and (pointer:fine){.cm-audit-group:hover{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,var(--dsw-alias-border-l1));}}
      .cm-audit-group.is-active{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 15%,var(--dsw-alias-bg-layer-1));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-border-l1));}
      .cm-audit-group.is-partial{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,var(--dsw-alias-border-l1));border-style:dashed;}
      .cm-audit-group:disabled{opacity:.5;cursor:default;}
      .cm-audit-search{display:block;width:100%;height:30px;margin-top:8px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:11.5px;outline:0;}
      .cm-audit-search::placeholder{color:var(--dsw-alias-label-secondary);}
      .cm-audit-search:focus{border-color:var(--dsw-alias-brand-primary);}
      .cm-audit-select-hint{margin-top:4px;}
      .cm-audit-file-head{display:flex;justify-content:space-between;gap:8px;padding:6px 7px 2px 27px;font-size:9.5px;letter-spacing:.05em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);font-weight:650;}
      .cm-audit-file-list{display:flex;flex-direction:column;gap:1px;margin-top:8px;max-height:290px;overflow:auto;padding-top:6px;border-top:1px solid var(--dsw-alias-border-l1);}
      .cm-audit-file{display:flex;flex:none;align-items:center;gap:8px;padding:5px 6px;border-radius:6px;border-left:2px solid transparent;cursor:pointer;min-width:0;user-select:none;}
      @media (hover:hover) and (pointer:fine){.cm-audit-file:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,var(--dsw-alias-bg-layer-1));}}
      .cm-audit-file.is-selected{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 13%,var(--dsw-alias-bg-layer-1));border-left-color:var(--dsw-alias-brand-primary);}
      @media (hover:hover) and (pointer:fine){.cm-audit-file.is-selected:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 17%,var(--dsw-alias-bg-layer-1));}}
      .cm-audit-file.is-selected .cm-audit-file-path{color:var(--dsw-alias-label-primary);font-weight:600;}
      .cm-audit-file-disabled{opacity:.6;cursor:default;}
      .cm-audit-file input{accent-color:var(--dsw-alias-brand-primary);flex:none;width:14px;height:14px;margin:0;}
      .cm-audit-file-path{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:11.5px/1.4 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;}
      .cm-audit-file-status{flex:none;font-size:9.5px;font-weight:650;line-height:1.2;padding:2px 6px;border-radius:5px;border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);white-space:nowrap;}
      .cm-audit-file-status.is-audited{color:var(--cm-text-success);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 38%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 9%,transparent);}
      .cm-audit-file-status.is-changed{color:var(--cm-text-warn);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 10%,transparent);}
      .cm-audit-file-status.is-new{color:var(--dsw-alias-label-secondary);}
      .cm-audit-file-meta{flex:none;color:var(--dsw-alias-label-secondary);font-size:10.5px;white-space:nowrap;}
      .cm-audit-coverage{display:flex;flex-direction:column;gap:4px;margin-top:8px;}
      .cm-audit-coverage-line{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);}
      .cm-audit-coverage-changed{color:var(--cm-text-warn);font-weight:600;}
      .cm-audit-filters{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;}
      .cm-audit-filter{appearance:none;min-height:26px;padding:4px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:10.5px;font-weight:600;line-height:1.2;cursor:pointer;white-space:nowrap;}
      @media (hover:hover) and (pointer:fine){.cm-audit-filter:hover{color:var(--dsw-alias-brand-primary);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 40%,var(--dsw-alias-border-l1));}}
      .cm-audit-filter.is-active{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 15%,var(--dsw-alias-bg-layer-1));border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 55%,var(--dsw-alias-border-l1));}
      .cm-audit-filter:disabled{opacity:.5;cursor:default;}
      .cm-audit-summary{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:8px;font-size:11px;color:var(--dsw-alias-label-secondary);}
      .cm-audit-warn{color:var(--cm-text-error);}
      .cm-audit-notes{display:flex;flex-direction:column;gap:3px;margin-top:6px;}
      .cm-audit-question{display:block;width:100%;min-height:56px;padding:9px 11px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.5;resize:vertical;outline:0;}
      .cm-audit-question::placeholder{color:var(--dsw-alias-label-secondary);}
      .cm-audit-question:focus{border-color:var(--dsw-alias-brand-primary);}
      .cm-audit-question:disabled,.cm-audit-search:disabled{opacity:.65;cursor:default;}
      .cm-audit-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
      .cm-audit-actions .cm-btn{padding:8px 12px;}
      .cm-audit-history{margin-top:4px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1);display:flex;flex-direction:column;gap:8px;min-width:0;}
      .cm-audit-history-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;}
      .cm-audit-history-list{display:flex;flex-direction:column;gap:4px;max-height:260px;overflow:auto;padding-right:2px;}
      .cm-audit-history-row{display:flex;align-items:stretch;gap:4px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);min-width:0;}
      .cm-audit-history-row.is-selected{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary) 50%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,var(--dsw-alias-bg-layer-2));}
      .cm-audit-history-row.is-confirming{flex-wrap:wrap;align-items:center;padding:8px 10px;border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,var(--dsw-alias-bg-layer-2));}
      .cm-audit-history-open{flex:1;min-width:0;display:flex;align-items:center;gap:8px;padding:8px 10px;border:0;border-radius:9px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;}
      @media (hover:hover) and (pointer:fine){.cm-audit-history-open:hover{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 7%,transparent);}}
      .cm-audit-history-open:disabled{opacity:.6;cursor:default;}
      .cm-audit-history-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}
      .cm-audit-history-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
      .cm-audit-history-meta{font-size:10.5px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
      .cm-audit-history-score{flex:none;font-size:11px;font-weight:650;color:var(--dsw-alias-brand-primary);white-space:nowrap;}
      .cm-audit-history-score.is-empty{color:var(--dsw-alias-label-secondary);font-weight:500;}
      .cm-audit-history-delete{width:30px;height:auto;min-height:30px;align-self:center;border:0;background:transparent;border-radius:7px;padding:0 6px;}
      @media (hover:hover) and (pointer:fine){.cm-audit-history-delete:hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);color:var(--cm-text-error);}}
      .cm-audit-history-confirm-text{flex:1 1 160px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);}
      .cm-audit-history-confirm-actions{display:flex;gap:6px;flex-wrap:wrap;}
      .cm-audit-history-confirm-actions .cm-btn{min-height:30px;padding:5px 10px;font-size:11.5px;}
      .cm-btn-danger{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,var(--dsw-alias-bg-layer-1));border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,var(--dsw-alias-border-l1));color:var(--cm-text-error);}
      .cm-audit-rate{display:flex;flex-direction:column;gap:5px;padding:10px 11px;border-radius:10px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 25%,var(--dsw-alias-border-l1));background:var(--dsw-alias-bg-layer-2);}
      .cm-audit-rate-head{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;}
      .cm-audit-rate-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;}
      .cm-audit-rate-input{flex:0 1 110px;width:110px;min-width:80px;height:32px;font-size:12.5px;}
      .cm-audit-rate-row .cm-btn{min-height:32px;padding:6px 12px;font-size:11.5px;}
      .cm-audit-rate-source{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
      .cm-audit-rate-reviewer{width:100%;max-width:320px;height:30px;font-size:12px;}
      .cm-audit-history-source{opacity:.85;}
      .cm-audit-authorship{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:var(--dsw-alias-label-secondary);margin:4px 0;}
      .cm-audit-authorship-item{white-space:normal;overflow-wrap:anywhere;}
      .cm-clarify{display:flex;flex-direction:column;gap:6px;}
      .cm-clarify-form{display:flex;flex-direction:column;gap:8px;padding:10px 11px;border-radius:10px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 25%,var(--dsw-alias-border-l1));background:var(--dsw-alias-bg-layer-2);}
      .cm-clarify-form-head{display:flex;flex-direction:column;gap:2px;}
      .cm-clarify-title{font-size:12.5px;font-weight:650;color:var(--dsw-alias-label-primary);}
      .cm-clarify-fields{display:flex;flex-wrap:wrap;gap:8px;}
      .cm-clarify-field{display:flex;flex-direction:column;gap:3px;min-width:150px;max-width:100%;flex:1 1 150px;font-size:11px;color:var(--dsw-alias-label-secondary);}
      .cm-clarify-field .cm-input,.cm-clarify-field .cm-select{width:100%;max-width:100%;height:30px;font-size:12px;}
      .cm-clarify-changes{display:flex;flex-direction:column;gap:3px;padding:7px 9px;border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-brand-primary) 8%,transparent);font-size:11.5px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
      .cm-clarify-change-list{margin:0;padding-left:16px;display:flex;flex-direction:column;gap:2px;}
      .cm-clarify-actions{display:flex;gap:6px;flex-wrap:wrap;}
      .cm-clarify-actions .cm-btn{min-height:30px;padding:5px 10px;font-size:11.5px;}
      .cm-quality{display:flex;flex-direction:column;gap:8px;}
      .cm-quality-chips{display:flex;flex-wrap:wrap;gap:6px;}
      .cm-quality-chip{appearance:none;border:1px solid var(--dsw-alias-border-l1);background:transparent;color:var(--dsw-alias-label-secondary);border-radius:999px;padding:4px 10px;font-size:11.5px;cursor:pointer;font-family:inherit;}
      .cm-quality-chip.is-active{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,var(--dsw-alias-brand-primary) 10%,transparent);}
      .cm-quality-filters{font-size:11.5px;color:var(--dsw-alias-label-secondary);}
      .cm-quality-filters summary{cursor:pointer;}
      .cm-quality-fields{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px;}
      .cm-quality-field{display:flex;flex-direction:column;gap:3px;min-width:120px;max-width:100%;font-size:11px;}
      .cm-quality-field .cm-select{max-width:100%;}
      .cm-quality-headline{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;}
      .cm-quality-average{font-size:26px;font-weight:700;color:var(--dsw-alias-brand-primary);line-height:1;}
      .cm-quality-average-unit{font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary);margin-left:2px;}
      .cm-quality-no-ratings{font-size:14px;font-weight:600;color:var(--dsw-alias-label-secondary);}
      .cm-quality-author-scope{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
      .cm-quality-counts{font-size:11.5px;color:var(--dsw-alias-label-secondary);}
      .cm-quality-subtitle{margin:6px 0 4px;font-size:11.5px;font-weight:650;color:var(--dsw-alias-label-secondary);text-transform:uppercase;letter-spacing:.02em;}
      .cm-quality-authors,.cm-quality-recent{display:flex;flex-direction:column;gap:4px;}
      .cm-quality-author-row,.cm-quality-recent-row{display:flex;align-items:baseline;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:4px 0;border-top:1px solid var(--dsw-alias-border-l1);}
      .cm-quality-author-name,.cm-quality-recent-topic{font-size:12px;font-weight:600;overflow-wrap:anywhere;min-width:0;}
      .cm-quality-author-score,.cm-quality-recent-score{font-size:12px;font-weight:650;color:var(--dsw-alias-brand-primary);white-space:nowrap;}
      .cm-quality-author-counts,.cm-quality-recent-meta{font-size:11px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
      .cm-quality-recent-main{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 160px;}
      .cm-quality-active{overflow-wrap:anywhere;}
      .cm-audit-progress{display:flex;flex-direction:column;gap:8px;}
      .cm-report-stream{margin:0;max-height:460px;overflow:auto;padding:11px 12px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font:12px/1.55 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;white-space:pre-wrap;overflow-wrap:anywhere;}
      .cm-report{display:flex;flex-direction:column;gap:6px;max-height:560px;overflow:auto;padding-right:4px;min-width:0;}
      .cm-md-heading{font-weight:650;color:var(--dsw-alias-label-primary);line-height:1.3;margin-top:8px;overflow-wrap:anywhere;}
      .cm-md-h1{font-size:17px;}
      .cm-md-h2{font-size:14.5px;}
      .cm-md-h3{font-size:13px;}
      .cm-md-p{margin:0;font-size:12.5px;line-height:1.55;overflow-wrap:anywhere;}
      .cm-md-list{margin:2px 0;padding-inline-start:26px;}
      .cm-report ul.cm-md-list{list-style:disc outside;}
      .cm-report ol.cm-md-list{list-style:decimal outside;}
      .cm-md-bullet{display:list-item;font-size:13px;line-height:1.6;overflow-wrap:anywhere;}
      .cm-md-bullet+.cm-md-bullet{margin-top:6px;}
      .cm-md-bullet::marker{color:var(--dsw-alias-brand-primary);}
      .cm-md-path{font-size:.94em;color:var(--dsw-alias-label-secondary);user-select:all;overflow-wrap:anywhere;}
      .cm-md-code{font:11.5px/1.4 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;padding:1px 4px;border-radius:4px;background:var(--dsw-alias-bg-layer-2);overflow-wrap:anywhere;}
      .cm-md-link{color:var(--dsw-alias-brand-primary);text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere;}
      .cm-md-pre{margin:2px 0;padding:9px 11px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font:11.5px/1.5 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;white-space:pre-wrap;overflow-wrap:anywhere;overflow:auto;}
      .cm-md-table-wrap{margin:2px 0;overflow-x:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);}
      .cm-md-table{border-collapse:collapse;width:100%;font-size:12px;line-height:1.45;}
      .cm-md-table th,.cm-md-table td{padding:6px 10px;text-align:left;vertical-align:top;border-bottom:1px solid var(--dsw-alias-border-l1);overflow-wrap:anywhere;min-width:60px;}
      .cm-md-table th{font-weight:650;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);}
      .cm-md-table tr:last-child td{border-bottom:none;}
      .cm-md-table .cm-md-code{white-space:pre-wrap;}
      .cm-audit-empty{padding:14px;text-align:center;font-size:12px;color:var(--dsw-alias-label-secondary);}
      .cm-audit-doc{display:flex;flex-direction:column;gap:10px;min-width:0;}
      .cm-audit-doc-meta{display:flex;flex-wrap:wrap;gap:4px 10px;font-size:10.5px;color:var(--dsw-alias-label-secondary);}
      .cm-audit-doc-tools{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}
      .cm-audit-doc-verdict{display:flex;flex-direction:column;gap:5px;padding:10px 12px;border-radius:10px;border:1px solid color-mix(in srgb,var(--dsw-alias-brand-primary) 25%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-brand-primary) 6%,var(--dsw-alias-bg-layer-2));min-width:0;}
      .cm-audit-doc-heading{margin:0;font-size:13px;font-weight:650;line-height:1.3;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
      .cm-audit-doc-section{display:flex;flex-direction:column;gap:5px;min-width:0;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1);}
      .cm-audit-doc-section.is-findings{scroll-margin-top:12px;outline:none;}
      .cm-audit-doc-details{border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);padding:8px 10px;min-width:0;}
      .cm-audit-doc-details summary{cursor:pointer;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
      .cm-audit-doc-details[open] summary{margin-bottom:6px;}
      .cm-audit-doc-files{margin:0;padding:8px 10px 8px 26px;display:flex;flex-direction:column;gap:3px;max-height:220px;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);font:11px/1.45 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;overflow-wrap:anywhere;}
      .cm-audit-doc-intro{min-width:0;}
      .cm-audit-check{display:flex;align-items:flex-start;gap:8px;font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary);cursor:pointer;overflow-wrap:anywhere;}
      .cm-audit-check input{flex:none;margin:2px 0 0;}
      .cm-evidence{display:flex;flex-direction:column;gap:8px;min-width:0;}
      .cm-evidence-group{display:flex;flex-direction:column;gap:7px;min-width:0;}
      .cm-h3,.cm-h4{margin:0;color:var(--dsw-alias-label-primary);line-height:1.3;overflow-wrap:anywhere;}
      .cm-h3{font-size:13.5px;font-weight:650;}
      .cm-h4{font-size:12px;font-weight:650;}
      .cm-evidence-card{display:flex;flex-direction:column;gap:5px;min-width:0;padding:9px 11px;border:1px solid var(--dsw-alias-border-l1);border-left:3px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);}
      .cm-evidence-card[data-status="verified_code"],.cm-evidence-card[data-status="reproduced"]{border-left-color:var(--cm-text-success);}
      .cm-evidence-card[data-status="needs_check"],.cm-evidence-card[data-status="missing_context"]{border-left-color:var(--cm-text-warn);}
      .cm-evidence-card[data-status="invalid_evidence"]{border-left-color:var(--cm-text-error);}
      .cm-evidence-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:11.5px;line-height:1.35;}
      .cm-evidence-id{font:11px/1.3 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;color:var(--dsw-alias-label-secondary);}
      .cm-evidence-claim{margin:0;font-size:12.5px;font-weight:600;line-height:1.45;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
      .cm-evidence-meta{margin:0;font-size:11.5px;line-height:1.45;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
      .cm-evidence-muted{font-style:italic;}
      .cm-evidence-problems{margin:0;padding-left:18px;font-size:11px;line-height:1.45;color:var(--cm-text-warn);overflow-wrap:anywhere;}
      .cm-evidence-ref{display:flex;flex-direction:column;gap:3px;margin-top:5px;min-width:0;}
      .cm-evidence-ref code{font:11px/1.4 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
      .cm-evidence-quote{margin:0;padding:7px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);font:11.5px/1.5 ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace;color:var(--dsw-alias-label-primary);white-space:pre-wrap;overflow-wrap:anywhere;max-height:220px;overflow:auto;}
      .cm-evidence-details,.cm-evidence-collapsed{padding:7px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);min-width:0;}
      .cm-evidence-details summary,.cm-evidence-collapsed summary{cursor:pointer;font-size:11.5px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
      .cm-evidence-details[open] summary,.cm-evidence-collapsed[open] summary{margin-bottom:6px;}
      .cm-evidence-details summary:focus-visible,.cm-evidence-collapsed summary:focus-visible,.cm-audit-check input:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
      .cm-audit-rating{margin-top:2px;min-width:0;}
      .cm-audit-file-method{flex:none;font-size:9.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;}
      .cm-audit-goto{flex:none;}
      .cm-audit-hidden{margin:4px 0 0;}
      .cm-audit-warning{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 9px;border-radius:8px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary) 45%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 9%,transparent);font-size:11px;color:var(--cm-text-warn);}
      .cm-audit-skipped{margin:0 0 4px;}
      .cm-audit-result{min-width:0;}
      .cm-audit-result-slot{display:flex;flex-direction:column;gap:10px;min-width:0;}
      .cm-audit-memo{border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);padding:8px 10px;min-width:0;}
      .cm-audit-memo summary{cursor:pointer;font-size:11.5px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
      .cm-audit-memo[open] summary{margin-bottom:6px;}
      .cm-audit-history-confirm-main{flex:1 1 160px;min-width:0;display:flex;flex-direction:column;gap:2px;}
      .cm-audit-history-confirm-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere;}
      .cm-audit-history-confirm-meta{font-size:10.5px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;}
      .cm-audit-group{max-width:100%;overflow:hidden;text-overflow:ellipsis;}
      .cm-work.cm-work-wide:not(.cm-work-solo){grid-template-columns:minmax(0,1.24fr) minmax(340px,.92fr);}
      .cm-work.cm-work-narrow{grid-template-columns:minmax(0,1fr);}
      .cm-work.cm-work-narrow .cm-editor-wrap{height:320px;}
      .cm-work.cm-work-narrow .cm-result-head,.cm-work.cm-work-narrow .cm-result-body{padding:12px;}
      .cm-work.cm-work-narrow .cm-toolbar-spacer{display:none;}
      .cm-work.cm-work-wide .cm-audit-goto{display:none;}
      .cm-work.cm-work-narrow .cm-audit-goto{display:inline-flex;align-items:center;}
      .cm-work.cm-work-narrow .cm-panel-modes{align-items:flex-start;flex-direction:column;}
      .cm-work.cm-work-narrow .cm-audit-file-list{max-height:45vh;}
      .cm-result-head{flex-wrap:wrap;}
      .cm-result-head > div{min-width:0;max-width:100%;}
      .cm-sub,.cm-title,.cm-next-desc,.cm-result-status span,.cm-audit-doc-meta,
      .cm-audit-file-meta,.cm-audit-file-status,.cm-audit-file-method,.cm-audit-history-title,
      .cm-audit-history-meta,.cm-audit-doc-files,.cm-recent-meta,.cm-row-meta{
        overflow-wrap:anywhere;word-break:break-word;
      }
      .cm-audit-file-meta{white-space:normal;}
      .cm-audit-file{flex-wrap:wrap;}
      .cm-audit-file-path{white-space:pre-wrap;overflow-wrap:anywhere;text-overflow:clip;overflow:visible;}
      .cm-root,.cm-shell,.cm-work,.cm-audit-file-list{max-width:100%;min-width:0;}
      .cm-audit-file-list{overflow-x:hidden;}
      @container (max-width:540px){
        .cm-audit-file-head{display:none;}
        .cm-audit-file{display:grid;grid-template-columns:auto auto minmax(0,1fr);gap:5px 8px;padding-block:10px;}
        .cm-audit-file input{grid-row:1/3;align-self:start;}
        .cm-audit-file-path{grid-column:2/-1;}
        .cm-audit-file-status{grid-column:2;justify-self:start;}
        .cm-audit-file-method,.cm-audit-file-meta{grid-column:3;white-space:normal;}
      }
      .cm-checks{margin-bottom:14px;}
      .cm-quality-details>summary{cursor:pointer;font-weight:600;overflow-wrap:anywhere;}
      .cm-quality-details[open]>summary{margin-bottom:12px;}
      .cm-quality-details .cm-quality{padding:0;border:0;}
      @media (max-width:780px){
        .cm-panel-modes{align-items:flex-start;flex-direction:column;}
        .cm-model-field{flex-basis:100%;}
      }
      @media (prefers-reduced-motion: reduce){
        .cm-root *,.cm-root *::before,.cm-root *::after{
          animation-duration:0.001ms !important;animation-iteration-count:1 !important;
          transition-duration:0.001ms !important;transition-delay:0s !important;scroll-behavior:auto !important;
        }
      }
      .cm-root button,.cm-root summary{min-height:24px;}
      .cm-root button{min-width:24px;}
      .cm-root button:not(:disabled):active{filter:brightness(.92);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2);}
      .cm-root button:disabled{opacity:.55;cursor:not-allowed;}
      .cm-root .cm-toast{display:flex;align-items:center;justify-content:space-between;gap:8px;}
      .cm-root .cm-audit-file-path{font-size:12px;}
      .cm-root a{color:var(--dsw-alias-brand-primary);text-decoration:underline;}
      .cm-root input[type="checkbox"],.cm-root input[type="radio"]{width:24px;height:24px;min-width:24px;min-height:24px;accent-color:var(--dsw-alias-brand-primary);}
      .cm-root .cm-eyebrow,.cm-root .cm-chip,.cm-root .cm-metric-label,.cm-root .cm-metric-unit,.cm-root .cm-metric-note,
      .cm-root .cm-sub,.cm-root .cm-legend,.cm-root .cm-chart-hover,.cm-root .cm-count,.cm-root .cm-due-date small,
      .cm-root .cm-row-meta,.cm-root .cm-weak-score,.cm-root .cm-weak-meta,.cm-root .cm-more,.cm-root .cm-kind,
      .cm-root .cm-recent-meta,.cm-root .cm-banner-text,.cm-root .cm-copy-box,
      .cm-root .cm-empty-hint,.cm-root .cm-editor-toolbar .cm-btn,
      .cm-root .cm-editor-toolbar .cm-select,.cm-root .cm-action-note,.cm-root .cm-change-count,
      .cm-root .cm-mini-btn,.cm-root .cm-hunk-head,.cm-root .cm-hunk-btn,.cm-root .cm-details summary,
      .cm-root .cm-result-actions .cm-btn,.cm-root .cm-note,.cm-root .cm-toast,.cm-root .cm-mode-hint,
      .cm-root .cm-audit-label,.cm-root .cm-audit-sub,.cm-root .cm-audit-group,.cm-root .cm-audit-search,
      .cm-root .cm-audit-file-meta,.cm-root .cm-audit-filter,.cm-root .cm-audit-summary,
      .cm-root .cm-audit-history-meta,.cm-root .cm-audit-history-score,
      .cm-root .cm-audit-history-confirm-actions .cm-btn,.cm-root .cm-audit-rate-row .cm-btn,
      .cm-root .cm-audit-authorship,.cm-root .cm-clarify-field,.cm-root .cm-clarify-changes,
      .cm-root .cm-clarify-actions .cm-btn,.cm-root .cm-quality-chip,.cm-root .cm-quality-filters,
      .cm-root .cm-quality-field,.cm-root .cm-quality-counts,.cm-root .cm-quality-subtitle,
      .cm-root .cm-quality-author-counts,.cm-root .cm-quality-recent-meta,.cm-root .cm-audit-doc-meta,
      .cm-root .cm-evidence-head,.cm-root .cm-evidence-meta,.cm-root .cm-evidence-problems,
      .cm-root .cm-evidence-details summary,.cm-root .cm-evidence-collapsed summary,
      .cm-root .cm-audit-warning,.cm-root .cm-audit-memo summary,
      .cm-root .cm-audit-history-confirm-meta,.cm-root .cm-audit-file-status,
      .cm-root .cm-audit-file-method,.cm-root .cm-audit-file-head,
      .cm-root .cm-score-label,.cm-root .cm-score-max,.cm-root .cm-score-note,
      .cm-root .cm-audit-doc-files,.cm-root .cm-evidence-id,
      .cm-root .cm-evidence-ref code,.cm-root .cm-evidence-quote{font-size:12px;}
      @media (pointer:coarse){
        .cm-root .cm-mode-btn,.cm-root .cm-mini-btn,.cm-root .cm-btn,.cm-root .cm-icon-btn,.cm-select,.cm-root .cm-tab,.cm-root .cm-more-btn,.cm-root .cm-audit-file,.cm-root .cm-audit-group,.cm-root .cm-audit-filter,.cm-root .cm-audit-rank-btn,.cm-root .cm-audit-notes-btn{min-height:44px;}
        .cm-root .cm-icon-btn,.cm-root .cm-result .cm-icon-btn,.cm-root .cm-audit-history-delete{min-width:44px;min-height:44px;}
        .cm-root .cm-audit-rate-input,.cm-root .cm-audit-rate-reviewer{min-height:44px;}
        .cm-root .cm-audit-group,.cm-root .cm-audit-filter{padding:8px 12px;}
      }
      .cm-editor-toolbar .cm-select-wrap{margin-right:4px;}
      .cm-audit-history-head{align-items:center;flex-wrap:wrap;}
      .cm-audit-history-head>div{flex:1 1 200px;min-width:0;overflow-wrap:anywhere;}
      .cm-audit-summary{margin:8px 0;font-weight:600;color:var(--dsw-alias-label-primary);}
      .cm-audit-files-head>div:first-child{flex:1 1 180px;}
      .cm-scan-details,.cm-study-empty{color:var(--dsw-alias-label-secondary);font-size:12px;}
      .cm-scan-details summary,.cm-study-empty summary{cursor:pointer;padding:6px 0;}
      .cm-audit-result-slot>.cm-result{overflow:visible;}
      .cm-audit-result-slot .cm-report{max-height:none;overflow:visible;}
      .cm-audit-result-slot>.cm-result>.cm-result-head{position:sticky;top:0;z-index:2;max-height:36vh;overflow:auto;background:var(--dsw-alias-bg-layer-1);border-radius:10px 10px 0 0;}
      .cm-audit-result-slot :is(button,input,textarea,select,summary,[tabindex],a,.cm-audit-doc-section.is-findings){scroll-margin-top:160px;}
      .cm-archive-heading{flex:1 1 180px;min-width:0;}
      .cm-archive-heading .cm-audit-doc-meta{margin-top:5px;}
      .cm-archive-heading .cm-audit-doc-meta span:nth-child(2){font-weight:650;color:var(--dsw-alias-label-primary);}
      .cm-archive-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;}
      .cm-project-warning{margin:0;flex-basis:100%;font-size:12.5px;line-height:1.5;color:var(--cm-text-warn);overflow-wrap:anywhere;}
      .cm-work.cm-reading{grid-template-columns:minmax(0,1fr);}
      .cm-reading>.cm-editor-card{display:none;}
      .cm-reading .cm-result-body{width:100%;max-width:1100px;margin-inline:auto;padding:clamp(14px,3vw,36px);}
      .cm-reading .cm-md-p,.cm-reading .cm-md-bullet{font-size:14px;line-height:1.65;}
      .cm-reading .cm-md-table{font-size:13px;}
      .cm-quality{margin-bottom:14px;}
      .cm-quality-recent summary{cursor:pointer;padding:6px 0;}
      .cm-quality-author-row{justify-content:flex-start;gap:8px 18px;}
      .cm-quality-author-name{flex:0 1 180px;}
      @container cm-panel (max-width:940px){
        .cm-check-grid{grid-template-columns:minmax(0,1fr);}
        .cm-metrics{grid-template-columns:repeat(2,minmax(0,1fr));}
      }
      @container cm-panel (max-width:560px){
        .cm-metric{padding:12px;}
        .cm-metric-label,.cm-metric-note{white-space:normal;overflow-wrap:anywhere;}
        .cm-metric-value{font-size:21px;}
        .cm-check-row{grid-template-columns:minmax(0,1fr);}
      }
      @container cm-panel (max-width:300px){
        .cm-metrics{grid-template-columns:minmax(0,1fr);}
      }
      .cm-grid.cm-grid-compact{grid-template-columns:minmax(0,1fr);}
      .cm-grid-compact>.cm-col{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(440px,100%),1fr));align-items:start;}
      .cm-study-empty{padding:5px 16px;}
      .cm-study-empty[open]>.cm-side-card{border:0;}
    `;

    

    function fill(template, vars = {}) {
      return String(template).replace(/\{(\w+)\}/g, (match, key) => {
        if (vars[key] === null || vars[key] === undefined) return '';
        return String(vars[key]);
      });
    }

    function cx(...parts) {
      return parts.filter(Boolean).join(' ');
    }

    let CM_TAB_GROUP = 0;

    function useUniqueId(prefix) {
      const ref = useRef(null);
      if (!ref.current) {
        CM_TAB_GROUP += 1;
        ref.current = `cm-${prefix}-${CM_TAB_GROUP}`;
      }
      return ref.current;
    }

    // B09: hover and focus pause the toast independently. The remaining time is
    // preserved across pauses and focus moves between children, and no owner
    // focus is moved here.
    function useToastController(toast, setToast, duration) {
      const timerRef = useRef(null);
      const remainingRef = useRef(duration);
      const startedRef = useRef(0);
      const pausedRef = useRef({ hover: false, focus: false });
      const activeRef = useRef(Boolean(toast));
      const mountedRef = useRef(true);

      const clearTimer = () => {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = null;
      };
      const isPaused = () => pausedRef.current.hover || pausedRef.current.focus;
      const arm = (ms) => {
        clearTimer();
        remainingRef.current = ms;
        startedRef.current = Date.now();
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          remainingRef.current = 0;
          activeRef.current = false;
          if (mountedRef.current) setToast('');
        }, ms);
      };
      const showToast = (message) => {
        activeRef.current = true;
        remainingRef.current = duration;
        startedRef.current = Date.now();
        clearTimer();
        setToast(message);
        if (!isPaused()) arm(duration);
      };
      const pauseToast = (reason) => {
        if (reason !== 'hover' && reason !== 'focus') return;
        if (pausedRef.current[reason]) return;
        pausedRef.current[reason] = true;
        if (timerRef.current) {
          clearTimer();
          const elapsed = Date.now() - startedRef.current;
          remainingRef.current = Math.max(0, remainingRef.current - elapsed);
        }
      };
      const resumeToast = (reason) => {
        if (reason === 'hover' || reason === 'focus') pausedRef.current[reason] = false;
        if (isPaused() || timerRef.current || !activeRef.current) return;
        if (remainingRef.current <= 0) {
          activeRef.current = false;
          setToast('');
          return;
        }
        arm(remainingRef.current);
      };
      const dismissToast = () => {
        clearTimer();
        activeRef.current = false;
        remainingRef.current = 0;
        pausedRef.current = { hover: false, focus: false };
        setToast('');
      };
      useEffect(() => {
        mountedRef.current = true;
        return () => {
          mountedRef.current = false;
          clearTimer();
        };
      }, []);
      return { showToast, pauseToast, resumeToast, dismissToast };
    }

    function prefersReducedMotion() {
      try {
        return typeof window !== 'undefined'
          && typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      } catch (error) {
        return false;
      }
    }

    function scrollBehavior() {
      return prefersReducedMotion() ? 'auto' : 'smooth';
    }

    function onTablistKeyDown(event, onSelect) {
      const key = event && event.key;
      if (!key) return;
      const current = event.currentTarget;
      const list = current && typeof current.closest === 'function'
        ? current.closest('[role="tablist"]')
        : current && current.parentElement;
      if (!list) return;
      const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
      const index = tabs.indexOf(current);
      if (index < 0) return;
      let next = -1;
      if (key === 'ArrowRight' || key === 'ArrowDown') next = (index + 1) % tabs.length;
      else if (key === 'ArrowLeft' || key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
      else if (key === 'Home') next = 0;
      else if (key === 'End') next = tabs.length - 1;
      if (next >= 0) {
        event.preventDefault();
        tabs.forEach((tab, tabIndex) => { tab.tabIndex = tabIndex === next ? 0 : -1; });
        if (tabs[next] && typeof tabs[next].focus === 'function') tabs[next].focus();
        return;
      }
      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        if (typeof onSelect === 'function') onSelect(index);
      }
    }

    function projectName(project, t) {
      if (project && project !== '—') return project;
      return t('projectUnknown');
    }

    const CODE_LANGUAGES = [
      'Python', 'JavaScript', 'TypeScript', 'Vue', 'Svelte', 'C', 'C++', 'C#', 'Java',
      'Kotlin', 'Scala', 'Go', 'Rust', 'Ruby', 'PHP', 'Swift', 'SQL', 'HTML', 'CSS',
      'SCSS', 'Sass', 'Less', 'PowerShell', 'Shell', 'Batch', 'Lua', 'Luau',
    ];
    const LANGUAGE_BY_EXT = {
      py: 'Python', pyw: 'Python', pyi: 'Python',
      js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'JavaScript',
      ts: 'TypeScript', tsx: 'TypeScript', vue: 'Vue', svelte: 'Svelte',
      c: 'C', h: 'C', cc: 'C++', cpp: 'C++', cxx: 'C++', hpp: 'C++', hh: 'C++',
      cs: 'C#', java: 'Java', kt: 'Kotlin', kts: 'Kotlin', scala: 'Scala',
      go: 'Go', rs: 'Rust', rb: 'Ruby', php: 'PHP', swift: 'Swift', sql: 'SQL',
      html: 'HTML', htm: 'HTML', css: 'CSS', scss: 'SCSS', sass: 'Sass', less: 'Less',
      ps1: 'PowerShell', psm1: 'PowerShell', psd1: 'PowerShell',
      sh: 'Shell', bash: 'Shell', zsh: 'Shell', fish: 'Shell', bat: 'Batch', cmd: 'Batch',
      lua: 'Lua', luau: 'Luau',
    };
    const SAMPLE_CODE = [
      'def average(numbers):',
      '    total = 0',
      '    for i in range(1, len(numbers)):',
      '        total += numbers[i]',
      '    return total / len(numbers)',
      '',
      'def find_max(numbers):',
      '    maximum = 0',
      '    for n in numbers:',
      '        if n > maximum:',
      '            maximum = n',
      '    return maximum',
      '',
      'def parse_prices(text):',
      '    prices = {}',
      '    for line in text.strip().splitlines():',
      '        name, price = line.split(",")',
      '        prices[name] = price',
      '    return prices',
    ].join('\n');

    function detectLanguage(filename) {
      const match = /\.([a-z0-9]+)$/i.exec(String(filename || ''));
      return (match && LANGUAGE_BY_EXT[match[1].toLowerCase()]) || 'Other';
    }

    function parseAiText(raw, action) {
      const text = String(raw || '').replace(/\r\n/g, '\n');
      if (action !== 'fix' && action !== 'improve') {
        return { fixed: null, explanation: text.trim(), ambiguous: false, empty: false };
      }
      const lines = text.split('\n');
      const indexes = marker => {
        const found = [];
        lines.forEach((line, index) => {
          if (line.trim() === marker) found.push(index);
        });
        return found;
      };
      const fixedStarts = indexes('<<<CODE_MENTOR_FIXED');
      const fixedEnds = indexes('CODE_MENTOR_FIXED>>>');
      const explanationStarts = indexes('<<<CODE_MENTOR_EXPLANATION');
      const explanationEnds = indexes('CODE_MENTOR_EXPLANATION>>>');
      const unambiguous = fixedStarts.length === 1 && fixedEnds.length === 1
        && explanationStarts.length === 1 && explanationEnds.length === 1;
      if (!unambiguous) {
        return { fixed: null, explanation: text.trim(), ambiguous: true, empty: false };
      }
      const fixedStart = fixedStarts[0];
      const fixedEnd = fixedEnds[0];
      const explanationStart = explanationStarts[0];
      const explanationEnd = explanationEnds[0];
      const ordered = fixedStart < fixedEnd && fixedEnd < explanationStart && explanationStart < explanationEnd;
      const outsideHasText = (...ranges) => ranges.some(([from, to]) => lines.slice(from, to).some(line => line.trim() !== ''));
      if (!ordered || outsideHasText(
        [0, fixedStart],
        [fixedEnd + 1, explanationStart],
        [explanationEnd + 1, lines.length],
      )) {
        return { fixed: null, explanation: text.trim(), ambiguous: true, empty: false };
      }
      const explanation = lines.slice(explanationStart + 1, explanationEnd).join('\n').trim();
      let fixedLines = lines.slice(fixedStart + 1, fixedEnd);
      const opensFence = line => /^```/.test(String(line ?? '').trim());
      const closesFence = line => /^```\s*$/.test(String(line ?? '').trim());
      if (fixedLines.length === 1 && opensFence(fixedLines[0])) {
        fixedLines = [];
      } else if (fixedLines.length >= 2
        && opensFence(fixedLines[0])
        && closesFence(fixedLines[fixedLines.length - 1])) {
        fixedLines = fixedLines.slice(1, -1);
      } else if (fixedLines.length > 0
        && (opensFence(fixedLines[0]) || closesFence(fixedLines[fixedLines.length - 1]))) {
        return { fixed: null, explanation, ambiguous: true, empty: false };
      }
      const fixedText = fixedLines.join('\n');
      if (!fixedText.trim()) {
        return {
          fixed: null,
          explanation,
          ambiguous: false,
          empty: true,
        };
      }
      return {
        fixed: fixedText,
        explanation,
        ambiguous: false,
        empty: false,
      };
    }

    function computeHunks(original, fixed) {
      const a = String(original).replace(/\r\n/g, '\n').split('\n');
      const b = String(fixed).replace(/\r\n/g, '\n').split('\n');
      if (a.length === b.length && a.every((line, index) => line === b[index])) return [];
      if (a.length * b.length > 4000000) {
        return [{ id: 0, aStart: 0, aEnd: a.length, bStart: 0, bEnd: b.length, removed: a, added: b }];
      }
      const dp = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
      for (let i = a.length - 1; i >= 0; i -= 1) {
        for (let j = b.length - 1; j >= 0; j -= 1) {
          dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
      const ops = [];
      let i = 0;
      let j = 0;
      while (i < a.length && j < b.length) {
        if (a[i] === b[j]) {
          ops.push({ t: 'same', a: i, b: j, line: a[i] });
          i += 1;
          j += 1;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
          ops.push({ t: 'del', a: i, b: j, line: a[i] });
          i += 1;
        } else {
          ops.push({ t: 'add', a: i, b: j, line: b[j] });
          j += 1;
        }
      }
      while (i < a.length) {
        ops.push({ t: 'del', a: i, b: j, line: a[i] });
        i += 1;
      }
      while (j < b.length) {
        ops.push({ t: 'add', a: i, b: j, line: b[j] });
        j += 1;
      }
      const hunks = [];
      let k = 0;
      let aPos = 0;
      let bPos = 0;
      while (k < ops.length) {
        if (ops[k].t === 'same') {
          aPos += 1;
          bPos += 1;
          k += 1;
          continue;
        }
        const aStart = aPos;
        const bStart = bPos;
        const removed = [];
        const added = [];
        while (k < ops.length && ops[k].t !== 'same') {
          if (ops[k].t === 'del') {
            removed.push(ops[k].line);
            aPos += 1;
          } else {
            added.push(ops[k].line);
            bPos += 1;
          }
          k += 1;
        }
        hunks.push({ id: hunks.length, aStart, aEnd: aPos, bStart, bEnd: bPos, removed, added });
      }
      return hunks;
    }

    function applyHunks(original, hunks, decisions) {
      const a = String(original).replace(/\r\n/g, '\n').split('\n');
      const result = [];
      let pos = 0;
      for (const hunk of hunks) {
        if (hunk.aStart > pos) result.push(...a.slice(pos, hunk.aStart));
        if (decisions[hunk.id] === 'accept') result.push(...hunk.added);
        else result.push(...a.slice(hunk.aStart, hunk.aEnd));
        pos = hunk.aEnd;
      }
      if (pos < a.length) result.push(...a.slice(pos));
      return result.join('\n');
    }

    function applyHunksInfo(original, hunks, decisions) {
      const list = Array.isArray(hunks) ? hunks : [];
      const accepted = list.filter(hunk => decisions && decisions[hunk.id] === 'accept').length;
      const text = applyHunks(original, list, decisions || {});
      return { text, accepted, empty: text.trim() === '' };
    }

    function pluralCategory(localeTag, count) {
      const value = Math.abs(Math.trunc(Number(count) || 0));
      if (localeTag === 'en') return value === 1 ? 'one' : 'many';
      if (localeTag === 'zh') return 'many';
      const mod10 = value % 10;
      const mod100 = value % 100;
      if (mod10 === 1 && mod100 !== 11) return 'one';
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'few';
      return 'many';
    }

    function fenceOpening(line) {
      const match = /^\s*(`{3,}|~{3,})(.*)$/.exec(String(line ?? ''));
      if (!match) return null;
      if (match[1][0] === '`' && match[2].includes('`')) return null;
      return { char: match[1][0], len: match[1].length };
    }

    function fenceCloses(line, fence) {
      if (!fence) return false;
      const match = /^\s*(`{3,}|~{3,})\s*$/.exec(String(line ?? ''));
      return Boolean(match && match[1][0] === fence.char && match[1].length >= fence.len);
    }

    function stripServiceMarkers(text, keepSections = false) {
      const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n');
      const out = [];
      let fence = null;
      let skipping = null;
      for (const line of lines) {
        if (skipping) {
          if (new RegExp(`<!--\\s*code-mentor-${skipping}:end\\s*-->`).test(line)) skipping = null;
          continue;
        }
        if (fence) {
          out.push(line);
          if (fenceCloses(line, fence)) fence = null;
          continue;
        }
        const start = /^\s*<!--\s*code-mentor-(candidates|review):start\s*-->\s*$/.exec(line);
        if (start) {
          skipping = start[1];
          continue;
        }
        if (/^\s*<!--\s*code-mentor-(?:audit|section|evidence):[^\r\n]*-->\s*$/.test(line)) {
          if (keepSections && /^\s*<!--\s*code-mentor-section:/.test(line)) out.push(line);
          continue;
        }
        out.push(line);
        const open = fenceOpening(line);
        if (open) fence = open;
      }
      return out.join('\n');
    }

    function reportFilesFromInfo(info, parsed) {
      const paths = new Map();
      const addPath = (value) => {
        if (typeof value !== 'string') return;
        const normalized = value.trim();
        if (!normalized) return;
        if (!paths.has(normalized)) paths.set(normalized, []);
      };
      const addEntry = (entry) => {
        if (typeof entry === 'string') {
          const text = entry.trim();
          if (!text) return;
          const parsedEntry = /^`?([^`(]+?)`?\s*(?:\((?:строки|lines|第)\s+([^)]*?)(?:\s*行)?\))?\s*$/i.exec(text);
          const filePath = parsedEntry ? parsedEntry[1].trim() : text;
          addPath(filePath);
          if (parsedEntry && parsedEntry[2] && parsedEntry[2].trim()) {
            paths.set(filePath, (paths.get(filePath) || []).concat(parsedEntry[2].trim()));
          }
          return;
        }
        if (!entry || typeof entry !== 'object') return;
        addPath(entry.path);
        const filePath = typeof entry.path === 'string' ? entry.path.trim() : '';
        if (!filePath) return;
        const ranges = paths.get(filePath) || [];
        const from = Number(entry.startLine);
        const to = Number(entry.endLine);
        if (Number.isFinite(from) && Number.isFinite(to) && to >= from) {
          const label = from === to ? `${from}` : `${from}-${to}`;
          if (!ranges.includes(label)) ranges.push(label);
        }
        if (Array.isArray(entry.ranges)) {
          for (const range of entry.ranges) {
            const text = String(range ?? '').trim();
            if (text && !ranges.includes(text)) ranges.push(text);
          }
        }
        paths.set(filePath, ranges);
      };
      if (info && typeof info === 'object') {
        for (const key of ['coverage', 'files']) {
          if (Array.isArray(info[key])) info[key].forEach(addEntry);
        }
      }
      if (paths.size === 0 && parsed && Array.isArray(parsed.files)) {
        parsed.files.forEach(addEntry);
      }
      return [...paths.entries()].map(([path, ranges]) => ({ path, ranges }));
    }

    function trustedReportMeta(info, parsed) {
      const source = info && typeof info === 'object' ? info : {};
      const entries = reportFilesFromInfo(source, parsed);
      const declared = typeof source.fileCount === 'number' || typeof source.fileCount === 'string'
        ? Number(source.fileCount) : NaN;
      const fileCount = Number.isFinite(declared) && declared >= 0 ? declared : entries.length;
      const project = typeof source.project === 'string' ? source.project.trim() : '';
      const ts = typeof source.ts === 'string' && source.ts.trim() ? source.ts.trim()
        : (typeof source.finishedAt === 'string' && source.finishedAt.trim() ? source.finishedAt.trim()
          : (typeof source.date === 'string' ? source.date.trim() : ''));
      return {
        entries,
        fileCount,
        project,
        ts,
        reportPath: typeof source.reportPath === 'string' ? source.reportPath : '',
        savedTs: typeof source.savedTs === 'string' ? source.savedTs : '',
      };
    }

    function renderInlineMarkdown(text) {
      const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|~~[^~]+~~|\*[^*\s](?:[^*]*[^*\s])?\*|(?<![A-Za-z0-9_])_[^_\s](?:[^_]*[^_\s])?_(?![A-Za-z0-9_])|\[[^\]]+\]\([^\s)]+\))/g;
      const parts = String(text || '').split(pattern);
      const out = [];
      parts.forEach((part, index) => {
        if (!part) return;
        const key = `m${index}`;
        if (part.length > 4 && ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__')))) {
          out.push(h('strong', { key }, renderInlineMarkdown(part.slice(2, -2))));
        } else if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
          out.push(h('code', { key, className: 'cm-md-code' }, part.slice(1, -1)));
        } else if (part.length > 4 && part.startsWith('~~') && part.endsWith('~~')) {
          out.push(h('del', { key }, renderInlineMarkdown(part.slice(2, -2))));
        } else if (part.length > 2 && ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_')))) {
          out.push(h('em', { key }, renderInlineMarkdown(part.slice(1, -1))));
        } else {
          const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
          if (link) {
            out.push(h('a', { key, href: link[2], target: '_blank', rel: 'noreferrer noopener', className: 'cm-md-link' }, renderInlineMarkdown(link[1])));
          } else {
            const local = /^\[([^\]]+)\]\(([^:\s)]+)\)$/.exec(part);
            out.push(local
              ? h('span', { key }, local[1], ' ', h('code', { className: 'cm-md-path' }, local[2]))
              : part);
          }
        }
      });
      return out;
    }

    function splitTableRow(line) {
      let text = String(line || '').trim();
      if (text.startsWith('|')) text = text.slice(1);
      if (text.endsWith('|') && !text.endsWith('\\|')) text = text.slice(0, -1);
      const cells = [];
      let current = '';
      let inCode = false;
      for (let index = 0; index < text.length; index += 1) {
        const char = text[index];
        if (char === '\\' && text[index + 1] === '|') {
          current += '|';
          index += 1;
        } else if (char === '`') {
          inCode = !inCode;
          current += char;
        } else if (char === '|' && !inCode) {
          cells.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      cells.push(current.trim());
      return cells;
    }

    function tableAlignments(line) {
      if (!String(line || '').includes('|')) return null;
      const cells = splitTableRow(line);
      if (!cells.length) return null;
      const normalized = cells.map(cell => cell.replace(/\s+/g, ''));
      if (!normalized.every(cell => /^:?-+:?$/.test(cell))) return null;
      return normalized.map((cell) => {
        const left = cell.startsWith(':');
        const right = cell.endsWith(':');
        if (left && right) return 'center';
        if (right) return 'right';
        if (left) return 'left';
        return null;
      });
    }

    function renderTable(header, aligns, rows, key) {
      const tableCell = (tag, value, column, rowKey) => h(tag, {
        key: `${rowKey}-${column}`,
        ...(aligns[column] ? { style: { textAlign: aligns[column] } } : {}),
      }, renderInlineMarkdown(value));
      return h('div', { key, className: 'cm-md-table-wrap' },
        h('table', { className: 'cm-md-table' },
          h('thead', null,
            h('tr', null, header.map((value, column) => tableCell('th', value, column, 'head')))
          ),
          rows.length
            ? h('tbody', null, rows.map((cells, rowIndex) =>
                h('tr', { key: `row-${rowIndex}` },
                  header.map((_, column) => tableCell('td', cells[column] || '', column, `row-${rowIndex}`))
                )))
            : null
        )
      );
    }

    function ReportView({ text }) {
      const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
      const out = [];
      let fence = null;
      let fenceLines = [];
      let key = 0;
      const levels = [];
      const closeLevel = () => {
        const list = levels.pop();
        const props = { key: key++, className: 'cm-md-list' };
        if (list.type === 'ol' && list.start !== 1) props.start = list.start;
        const element = h(list.type, props, list.items.map(item =>
          h('li', { key: item.key, className: 'cm-md-bullet' }, item.text, item.children)));
        if (levels.length) levels.at(-1).items.at(-1).children.push(element);
        else out.push(element);
      };
      const flushList = () => {
        while (levels.length) closeLevel();
      };
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        if (fence) {
          if (fenceCloses(line, fence)) {
            out.push(h('pre', { key: key++, className: 'cm-md-pre' }, fenceLines.join('\n')));
            fence = null;
            fenceLines = [];
          } else {
            fenceLines.push(line);
          }
          continue;
        }
        const open = fenceOpening(line);
        if (open) {
          flushList();
          fence = open;
          fenceLines = [];
          continue;
        }
        const trimmed = line.trim();
        if (!trimmed) {
          flushList();
          continue;
        }
        if (trimmed.includes('|') && index + 1 < lines.length) {
          const aligns = tableAlignments(lines[index + 1]);
          const header = splitTableRow(trimmed);
          if (aligns && header.length >= 2 && aligns.length === header.length) {
            flushList();
            const rows = [];
            let next = index + 2;
            while (next < lines.length) {
              const rowLine = lines[next];
              if (!rowLine.trim() || !rowLine.includes('|') || fenceOpening(rowLine)) break;
              rows.push(splitTableRow(rowLine));
              next += 1;
            }
            out.push(renderTable(header, aligns, rows, key++));
            index = next - 1;
            continue;
          }
        }
        const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed);
        if (heading) {
          flushList();
          const rawLevel = heading[1].length;
          const tag = `h${Math.min(6, rawLevel)}`;
          const level = Math.min(3, rawLevel);
          out.push(h(tag, { key: key++, className: `cm-md-heading cm-md-h${level}` }, renderInlineMarkdown(heading[2])));
          continue;
        }
        const marker = /^(\s*)(?:[-*]|(\d+)\.)\s+(.*)$/.exec(line);
        if (marker) {
          const indent = Math.min(12, marker[1].replace(/\t/g, '  ').length);
          const type = marker[2] === undefined ? 'ul' : 'ol';
          while (levels.length && levels.at(-1).indent > indent) closeLevel();
          if (levels.at(-1)?.indent === indent && levels.at(-1).type !== type) closeLevel();
          if (levels.at(-1)?.indent !== indent) {
            levels.push({ type, indent, start: Number(marker[2]), items: [] });
          }
          levels.at(-1).items.push({ key: key++, text: renderInlineMarkdown(marker[3]), children: [] });
          continue;
        }
        flushList();
        out.push(h('p', { key: key++, className: 'cm-md-p' }, renderInlineMarkdown(trimmed)));
      }
      flushList();
      if (fence) {
        out.push(h('pre', { key: key++, className: 'cm-md-pre' }, fenceLines.join('\n')));
      }
      if (!out.length) return h('p', { className: 'cm-md-p' }, '—');
      return h('div', { className: 'cm-report' }, out);
    }

    function evidenceStatusLabel(status, t) {
      if (status === 'verified_code') return t('auditEvidenceStatusVerifiedCode');
      if (status === 'reproduced') return t('auditEvidenceStatusReproduced');
      if (status === 'needs_check') return t('auditEvidenceStatusNeedsCheck');
      if (status === 'missing_context') return t('auditEvidenceStatusMissingContext');
      if (status === 'refuted') return t('auditEvidenceStatusRefuted');
      if (status === 'invalid_evidence') return t('auditEvidenceStatusInvalid');
      if (status === 'suggestion') return t('auditEvidenceStatusSuggestion');
      return String(status || '');
    }

    const EVIDENCE_SEVERITY_VALUES = new Set(['critical', 'major', 'minor', 'suggestion']);
    const EVIDENCE_STATUS_VALUES = new Set([
      'verified_code', 'reproduced', 'needs_check', 'missing_context', 'refuted', 'invalid_evidence', 'suggestion',
    ]);

    const evidenceIsRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
    const evidenceNonNegativeInt = value => Number.isInteger(value) && value >= 0;
    const evidenceText = value => typeof value === 'string';
    const evidenceSnapshotValid = snapshot => {
      if (!evidenceIsRecord(snapshot)) return false;
      if (snapshot.schemaVersion !== 1) return false;
      if (!evidenceText(snapshot.project) || !evidenceText(snapshot.generatedAt)) return false;
      if (snapshot.reportId !== undefined && !evidenceText(snapshot.reportId)) return false;
      if (!Array.isArray(snapshot.files)) return false;
      const paths = new Set();
      for (const file of snapshot.files) {
        if (!evidenceIsRecord(file) || !evidenceText(file.path) || !file.path || paths.has(file.path)) return false;
        if (!evidenceNonNegativeInt(file.lineCount)) return false;
        paths.add(file.path);
      }
      const coverage = snapshot.coverage;
      if (!evidenceIsRecord(coverage)) return false;
      for (const key of ['plannedFiles', 'sentFiles', 'totalSections', 'sentSections']) {
        if (!evidenceNonNegativeInt(coverage[key])) return false;
      }
      for (const key of ['processedFiles', 'processedSections']) {
        if (!(key in coverage) || (coverage[key] !== null && !evidenceNonNegativeInt(coverage[key]))) return false;
      }
      if (typeof coverage.complete !== 'boolean') return false;
      if (coverage.sentFiles > coverage.plannedFiles || coverage.sentSections > coverage.totalSections) return false;
      if (coverage.processedFiles !== null && coverage.processedFiles > coverage.sentFiles) return false;
      if (coverage.processedSections !== null && coverage.processedSections > coverage.sentSections) return false;
      return true;
    };

    function evidenceShapeValid(evidence) {
      if (!evidenceIsRecord(evidence)) return false;
      if (evidence.schemaVersion !== 1) return false;
      if (!evidenceSnapshotValid(evidence.snapshot)) return false;
      const snapshotFiles = new Map(evidence.snapshot.files.map(file => [file.path, file]));
      const validRef = (ref, options = {}) => {
        if (!evidenceIsRecord(ref)) return false;
        if (options.requested) {
          const line = n => n === null || (Number.isInteger(n) && n >= 1);
          if (!line(ref.from) || !line(ref.to) || (ref.to !== null && ref.from !== null && ref.to < ref.from)) return false;
          if (ref.pathHidden !== true) return !ref.pathHash && snapshotFiles.has(ref.path);
          if (ref.path !== undefined && ref.path !== '') return false;
          if (ref.pathHash !== undefined && !/^[0-9a-f]{16}$/.test(String(ref.pathHash))) return false;
          return true;
        }
        if (!evidenceText(ref.path) || !snapshotFiles.has(ref.path)) return false;
        if (!evidenceNonNegativeInt(ref.from) || !evidenceNonNegativeInt(ref.to) || ref.from < 1 || ref.to < ref.from) return false;
        if (options.verified && ref.to > snapshotFiles.get(ref.path).lineCount) return false;
        if (ref.quote !== undefined && !evidenceText(ref.quote)) return false;
        return true;
      };
      if (!Array.isArray(evidence.items)) return false;
      const ids = new Set();
      const statusCounts = new Map();
      let severe = 0;
      let verifiedSevere = 0;
      for (const item of evidence.items) {
        if (!evidenceIsRecord(item)) return false;
        if (typeof item.id !== 'string' || !/^C(0|[1-9][0-9]*)$/.test(item.id) || ids.has(item.id)) return false;
        ids.add(item.id);
        if (!EVIDENCE_SEVERITY_VALUES.has(item.severity) || !EVIDENCE_STATUS_VALUES.has(item.status)) return false;
        if (item.status === 'suggestion' && item.severity !== 'suggestion') return false;
        if (!evidenceText(item.claim)) return false;
        for (const key of ['evidence', 'requested', 'problems', 'reviewRefs']) {
          if (key in item && !Array.isArray(item[key])) return false;
        }
        for (const ref of [...(item.evidence || []), ...(item.reviewRefs || [])]) {
          if (!validRef(ref, { verified: true })) return false;
        }
        for (const ref of item.requested || []) {
          if (!validRef(ref, { requested: true })) return false;
        }
        for (const problem of item.problems || []) {
          if (!evidenceIsRecord(problem)) return false;
          for (const key of ['code', 'message', 'path', 'actual', 'offered', 'pathHash']) {
            if (problem[key] !== undefined && !evidenceText(problem[key])) return false;
          }
          for (const key of ['hidden', 'pathHidden']) {
            if (problem[key] !== undefined && typeof problem[key] !== 'boolean') return false;
          }
          if (problem.pathHash !== undefined && !/^[0-9a-f]{16}$/.test(problem.pathHash)) return false;
          if (problem.pathHidden === true && problem.path !== undefined && problem.path !== '') return false;
          if (problem.path !== undefined && problem.path !== '' && !validRef(problem, { verified: false })) return false;
          if (problem.pathHidden !== true && problem.pathHash !== undefined) return false;
        }
        for (const key of ['reason', 'reviewReason', 'reviewMissing', 'precondition', 'action', 'effect', 'check', 'fix', 'missing']) {
          if (item[key] !== undefined && !evidenceText(item[key])) return false;
        }
        if (item.duplicates !== undefined && !evidenceNonNegativeInt(item.duplicates)) return false;
        if (item.status === 'verified_code' || item.status === 'reproduced') {
          if (!Array.isArray(item.reviewRefs) || item.reviewRefs.length === 0) return false;
        }
        if (item.batch !== undefined && item.batch !== item.evidence?.[0]?.batch) return false;
        // Schema 1 has no trusted execution record for a reproduction.
        if (item.status === 'reproduced' || (item.status === 'verified_code' && item.missing)) return false;
        if (['verified_code', 'refuted'].includes(item.status) && item.reviewMissing) return false;
        statusCounts.set(item.status, (statusCounts.get(item.status) || 0) + 1);
        if (item.severity === 'critical' || item.severity === 'major') {
          severe += 1;
          if (item.status === 'verified_code' || item.status === 'reproduced') verifiedSevere += 1;
        }
      }
      if (!evidenceNonNegativeInt(evidence.uniqueCandidates) || evidence.uniqueCandidates !== evidence.items.length) return false;
      if (!evidenceNonNegativeInt(evidence.duplicates)) return false;
      if (evidence.totalCandidates !== evidence.uniqueCandidates + evidence.duplicates) return false;
      if (!evidenceNonNegativeInt(evidence.severeHypotheses) || evidence.severeHypotheses !== severe) return false;
      if (!evidenceNonNegativeInt(evidence.verifiedSevere) || evidence.verifiedSevere !== verifiedSevere) return false;
      if (!evidenceIsRecord(evidence.counts)) return false;
      for (const status of EVIDENCE_STATUS_VALUES) {
        if (status === 'suggestion' && !(status in evidence.counts) && !statusCounts.has(status)) continue;
        if (!evidenceNonNegativeInt(evidence.counts[status])) return false;
        if (evidence.counts[status] !== (statusCounts.get(status) || 0)) return false;
      }
      if (Object.keys(evidence.counts).some(key => !EVIDENCE_STATUS_VALUES.has(key) && evidence.counts[key] !== 0)) return false;
      if (!Array.isArray(evidence.parseErrors)) return false;
      for (const entry of evidence.parseErrors) {
        if (evidenceIsRecord(entry) && Object.values(entry).some(value => !['string', 'number', 'boolean'].includes(typeof value))) return false;
        if (entry === null) return false;
        if (typeof entry !== 'string' && !evidenceIsRecord(entry)) return false;
      }
      if (typeof evidence.modelReportPresent !== 'boolean') return false;
      const coverage = evidence.coverage;
      if (!evidenceIsRecord(coverage)) return false;
      for (const key of ['plannedFiles', 'sentFiles', 'totalSections', 'sentSections']) {
        if (!evidenceNonNegativeInt(coverage[key])) return false;
      }
      for (const key of ['processedFiles', 'processedSections']) {
        if (!(key in coverage) || (coverage[key] !== null && !evidenceNonNegativeInt(coverage[key]))) return false;
      }
      if (typeof coverage.complete !== 'boolean') return false;
      if (coverage.sentFiles > coverage.plannedFiles || coverage.sentSections > coverage.totalSections) return false;
      if (coverage.processedFiles !== null && coverage.processedFiles > coverage.sentFiles) return false;
      if (coverage.processedSections !== null && coverage.processedSections > coverage.sentSections) return false;
      for (const key of ['plannedFiles', 'sentFiles', 'totalSections', 'sentSections', 'processedFiles', 'processedSections', 'complete']) {
        if (coverage[key] !== evidence.snapshot.coverage[key]) return false;
      }
      if (coverage.plannedFiles !== evidence.snapshot.files.length) return false;
      const verification = evidence.verification;
      if (!evidenceIsRecord(verification)) return false;
      if (!['complete', 'partial', 'skipped', 'not-run'].includes(verification.status)) return false;
      if (verification.mode !== undefined && verification.mode !== 'programmatic' && verification.mode !== 'review') return false;
      for (const key of ['attempts', 'groups', 'processed', 'remaining', 'elapsedMs', 'inputChars']) {
        if (!evidenceNonNegativeInt(verification[key])) return false;
      }
      if (verification.tokens !== null && verification.tokens !== undefined && !evidenceNonNegativeInt(verification.tokens)) return false;
      const decisions = evidence.counts.verified_code + evidence.counts.refuted;
      if (decisions && (verification.mode !== 'review' || !verification.attempts || !verification.groups
        || verification.processed < decisions || !['complete', 'partial'].includes(verification.status))) return false;
      if (verification.processed + verification.remaining > severe) return false;
      if (verification.attempts > Math.max(verification.groups, verification.processed)) return false;
      if (verification.errors !== undefined) {
        if (!Array.isArray(verification.errors)) return false;
        for (const entry of verification.errors) {
          if (evidenceIsRecord(entry) && Object.values(entry).some(value => !['string', 'number', 'boolean'].includes(typeof value))) return false;
          if (typeof entry !== 'string' && !evidenceIsRecord(entry)) return false;
        }
      }
      return true;
    }

    const BoundaryBase = typeof React !== 'undefined' && React && React.Component
      ? React.Component
      : class {};
    class EvidenceBoundary extends BoundaryBase {
      constructor(props) {
        super(props);
        this.state = { failed: false };
      }

      static getDerivedStateFromError() {
        return { failed: true };
      }

      componentDidCatch() {}

      render() {
        if (this.state.failed) {
          const t = this.props.t;
          const key = this.props.compact ? 'auditEvidenceCardError' : 'auditEvidenceInvalid';
          return h('p', { className: 'cm-note cm-audit-warn', role: 'status' }, t(key));
        }
        return this.props.children;
      }
    }

    function AuditEvidenceView({ evidence, t, formatInt }) {
      if (!evidence || !evidenceShapeValid(evidence)) {
        return h('p', { className: 'cm-note cm-audit-warn', role: 'status' }, t('auditEvidenceInvalid'));
      }
      const items = evidence.items;
      const counts = evidence.counts || {};
      const coverage = evidence.coverage || {};
      const verification = evidence.verification || {};
      const parseErrors = Array.isArray(evidence.parseErrors) ? evidence.parseErrors : [];
      const main = items.filter(item => item.status === 'verified_code' || item.status === 'reproduced');
      const questions = items.filter(item => item.status === 'needs_check' || item.status === 'missing_context');
      const collapsed = items.filter(item => !main.includes(item) && !questions.includes(item));
      const verified = (Number(counts.verified_code) || 0) + (Number(counts.reproduced) || 0);
      const severeItems = items.filter(item => item.severity === 'critical' || item.severity === 'major');
      const severeConfirmed = severeItems.filter(item => item.status === 'verified_code' || item.status === 'reproduced').length;
      const skippedLabels = {
        'not-enabled': 'auditVerifyReasonNotEnabled',
        'no-candidates': 'auditVerifyReasonNoCandidates',
        'no-valid-severe-candidates': 'auditVerifyReasonNoValid',
        'extraction-error': 'auditVerifyReasonExtraction',
        'stopped': 'auditVerifyReasonStopped',
        'attempt-limit': 'auditVerifyReasonAttemptLimit',
        'budget': 'auditVerifyReasonBudget',
        'review-failed': 'auditVerifyReasonFailed',
        'review-parse-partial': 'auditVerifyReasonPartial',
      };
      const reasonKeys = {
          'review-not-run': 'auditEvidenceReasonReviewNotRun',
          'minor-not-reviewed': 'auditEvidenceReasonMinor',
          'review-missing-context': 'auditEvidenceReasonMissingContext',
          'review-budget': 'auditEvidenceReasonBudget',
          'review-limit': 'auditEvidenceReasonLimit',
          'review-stopped': 'auditEvidenceReasonStopped',
          'review-failed': 'auditEvidenceReasonFailed',
          'review-not-attempted': 'auditEvidenceReasonNotAttempted',
          'review-not-enabled': 'auditEvidenceReasonNotEnabled',
          'review-needs-check': 'auditEvidenceReasonNeedsCheck',
          'conflicting-review': 'auditEvidenceReasonConflicting',
          'invalid-decision': 'auditEvidenceReasonInvalidDecision',
          'claim-changed': 'auditEvidenceReasonClaimChanged',
          'refute-without-proof': 'auditEvidenceReasonRefuteProof',
          'refute-ref-invalid': 'auditEvidenceReasonRefuteInvalid',
          'confirm-without-reason': 'auditEvidenceReasonConfirmReason',
          'confirm-weak-reason': 'auditEvidenceReasonConfirmWeakReason',
          'confirm-unresolved-missing': 'auditEvidenceReasonConfirmUnresolvedMissing',
          'refute-weak-reason': 'auditEvidenceReasonRefuteWeakReason',
          'refute-unresolved-missing': 'auditEvidenceReasonRefuteUnresolvedMissing',
          'confirm-without-chain': 'auditEvidenceReasonConfirmChain',
          'confirm-ungrounded': 'auditEvidenceReasonConfirmGrounding',
          'confirm-ref-invalid': 'auditEvidenceReasonConfirmInvalid',
          'review-confirmed': 'auditEvidenceReasonReviewConfirmed',
          'review-refuted': 'auditEvidenceReasonReviewRefuted',
          'review-missing': 'auditEvidenceReasonReviewMissing',
      };
      const legacyDefaultReasons = new Set([
        'Проверка дала несколько решений для одного ID.',
        'Недопустимое решение проверки.',
        'Проверка изменила исходный тезис; подтверждение не переносится.',
        'Опровержение без ссылок не принято.',
        'Ссылка проверки на опровержение не сверена с текстом, переданным на перепроверку.',
        'Подтверждение без обоснования не принято.',
        'Подтверждение не подкреплено ссылками на фактически переданные фрагменты.',
        'Подтверждение должно объяснять, почему тезис верен, а не ограничиваться «да».',
        'В тезисе не заполнены условие, действие или последствие; вывод по коду неполон.',
        'Подтверждающие строки не связаны с тезисом, условием, действием или последствием.',
      ]);
      const reasonLabel = reason => {
        return reasonKeys[reason] ? t(reasonKeys[reason]) : '';
      };
      const reasonText = item => {
        const codeLabel = reasonLabel(item.reason);
        const raw = String(item.reviewReason || '').trim();
        const comment = raw && !legacyDefaultReasons.has(raw) ? raw : '';
        if (codeLabel && comment) return `${codeLabel} · ${t('auditEvidenceReviewerComment')}: ${comment}`;
        if (codeLabel) return codeLabel;
        if (comment) return `${t('auditEvidenceReviewerComment')}: ${comment}`;
        return '';
      };
      const severityLabel = severity => {
        if (severity === 'critical') return t('auditEvidenceSeverityCritical');
        if (severity === 'major') return t('auditEvidenceSeverityMajor');
        if (severity === 'minor') return t('auditEvidenceSeverityMinor');
        if (severity === 'suggestion') return t('auditEvidenceSeveritySuggestion');
        return '';
      };
      const fmt = value => (typeof formatInt === 'function'
        ? formatInt(Number(value) || 0)
        : String(Number(value) || 0));
      const renderQuoteMeta = ref => [
        ref && ref.hidden
          ? h('p', { key: 'hidden', className: 'cm-evidence-muted' },
              `${t('auditEvidenceHidden')}${ref.hash ? ` sha256:${ref.hash}` : ''}`)
          : null,
        ref && ref.truncated
          ? h('p', { key: 'truncated', className: 'cm-evidence-muted' }, t('auditEvidenceTruncated'))
          : null,
      ];
      const hiddenPathLabel = ref => `${t('auditEvidenceHidden')}${ref && ref.pathHash ? ` sha256:${ref.pathHash}` : ''}`;
      const refPathLabel = ref => (ref && ref.pathHidden === true ? hiddenPathLabel(ref) : (ref && ref.path) || '—');
      const renderRefs = item => {
        const refs = Array.isArray(item.evidence) ? item.evidence : [];
        const reviewRefs = Array.isArray(item.reviewRefs) ? item.reviewRefs : [];
        const requested = Array.isArray(item.requested) ? item.requested : [];
        const problems = Array.isArray(item.problems) ? item.problems : [];
        const showRequested = requested.length > 0 && (refs.length === 0 || problems.length > 0);
        if (refs.length === 0 && reviewRefs.length === 0 && !showRequested) return null;
        return h('details', { className: 'cm-evidence-details' },
          h('summary', null, t('auditEvidenceRefs')),
          showRequested
            ? h('div', { className: 'cm-evidence-ref' },
                h('p', { className: 'cm-evidence-muted' }, t('auditEvidenceRequested')),
                requested.map((ref, index) => h('code', {
                  key: `req-${item.id}-${index}`,
                  style: { display: 'block' },
                }, `${refPathLabel(ref)}:${ref.from ?? '?'}–${ref.to ?? '?'}`))
              )
            : null,
          refs.map((ref, index) => h('div', { key: `ref-${item.id}-${index}`, className: 'cm-evidence-ref' },
            h('code', null, `${ref.path}:${ref.from}–${ref.to}${ref.batch ? fill(t('auditEvidenceBatch'), { batch: ref.batch }) : ''}`),
            renderQuoteMeta(ref),
            ref.quote ? h('pre', { className: 'cm-evidence-quote' }, ref.quote) : null
          )),
          reviewRefs.map((ref, index) => h('div', { key: `rref-${item.id}-${index}`, className: 'cm-evidence-ref' },
            h('code', null, `${ref.path}:${ref.from}–${ref.to}${ref.batch ? fill(t('auditEvidenceBatch'), { batch: ref.batch }) : ''}`),
            renderQuoteMeta(ref),
            ref.quote ? h('pre', { className: 'cm-evidence-quote' }, ref.quote) : null
          ))
        );
      };
      const renderProblems = (item, problems) => {
        if (!problems.length) return null;
        return h('div', { className: 'cm-evidence-problems' },
          problems.map((problem, index) => {
            const pw = problem && typeof problem === 'object' && !Array.isArray(problem) ? problem : {};
            return h('div', { key: `p-${item.id}-${index}`, className: 'cm-evidence-problem' },
              h('p', { className: 'cm-evidence-meta' },
                `${t('auditEvidenceProblem')}: ${typeof problem === 'string' ? problem : (pw.message || t('auditEvidenceProblem'))}`),
              pw.hidden || pw.pathHidden === true
                ? h('p', { className: 'cm-evidence-muted' },
                    pw.hidden ? t('auditEvidenceHidden') : hiddenPathLabel(pw))
                : null,
              typeof pw.actual === 'string' && pw.actual
                ? h('div', { className: 'cm-evidence-compare' },
                    h('strong', null, t('auditEvidenceActual')),
                    h('pre', { className: 'cm-evidence-quote' }, pw.actual))
                : null,
              typeof pw.offered === 'string' && pw.offered
                ? h('div', { className: 'cm-evidence-compare' },
                    h('strong', null, t('auditEvidenceOffered')),
                    h('pre', { className: 'cm-evidence-quote' }, pw.offered))
                : null
            );
          })
        );
      };
      const renderCard = item => {
        const refs = Array.isArray(item.evidence) ? item.evidence : [];
        const primary = refs[0] || {};
        const requested = Array.isArray(item.requested) ? item.requested : [];
        const shownRef = primary.path ? primary : (requested[0] || {});
        const shownPath = shownRef.pathHidden === true ? hiddenPathLabel(shownRef) : shownRef.path;
        const problems = Array.isArray(item.problems) ? item.problems : [];
        const confirmed = item.status === 'verified_code' || item.status === 'reproduced';
        const reasonLine = reasonText(item);
        const severityText = severityLabel(item.severity);
        const fullProblemList = Array.isArray(item.problems) ? item.problems : [];
        return h('article', {
          className: 'cm-evidence-card',
          'data-status': item.status || '',
          'data-severity': item.severity || '',
        },
          h('div', { className: 'cm-evidence-head' },
            h('strong', null, `${severityText || t('auditEvidenceSeverityMajor')} · ${evidenceStatusLabel(item.status, t)}`),
            item.id ? h('span', { className: 'cm-evidence-id' }, item.id) : null
          ),
          h('p', { className: 'cm-evidence-claim' }, item.claim || ''),
          shownPath
            ? h('p', { className: 'cm-evidence-meta' },
                `${t('auditEvidenceLocation')}: ${shownPath}:${shownRef.from ?? '?'}–${shownRef.to ?? '?'}${(primary.batch || item.batch) ? fill(t('auditEvidenceBatch'), { batch: fmt(primary.batch || item.batch) }) : ''}`)
            : null,
          item.precondition ? h('p', { className: 'cm-evidence-meta' }, `${t('auditEvidenceCondition')}: ${item.precondition}`) : null,
          item.action ? h('p', { className: 'cm-evidence-meta' }, `${t('auditEvidenceAction')}: ${item.action}`) : null,
          item.effect ? h('p', { className: 'cm-evidence-meta' }, `${t('auditEvidenceEffect')}: ${item.effect}`) : null,
          reasonLine
            ? h('p', { className: 'cm-evidence-meta' }, `${t('auditEvidenceReason')}: ${reasonLine}`)
            : null,
          item.check ? h('p', { className: 'cm-evidence-meta' }, `${t('auditEvidenceCheck')}: ${item.check}`) : null,
          item.reviewMissing || item.missing
            ? h('p', { className: 'cm-evidence-meta' }, `${t('auditEvidenceMissing')}: ${item.reviewMissing || item.missing}`)
            : null,
          confirmed && item.fix
            ? h('p', { className: 'cm-evidence-meta' }, `${t('auditEvidenceFix')}: ${item.fix}`)
            : (confirmed ? null : h('p', { className: 'cm-evidence-meta cm-evidence-muted' }, t('auditEvidenceNoFix'))),
          renderProblems(item, fullProblemList),
          renderRefs(item)
        );
      };
      const wrapCard = (item, index) => h(EvidenceBoundary, {
        key: `ev-${item.id}-${index}`,
        t,
        compact: true,
      }, renderCard(item));
      const skippedReasonText = verification.skippedReason
        ? (skippedLabels[verification.skippedReason] ? t(skippedLabels[verification.skippedReason]) : verification.skippedReason)
        : '';
      const skippedText = verification.status === 'skipped' && verification.skippedReason
        ? `${t('auditVerifySkipped')} ${skippedReasonText}`
        : '';
      const body = h('section', { className: 'cm-evidence', 'aria-label': t('auditEvidenceTitle') },
        h('h3', { className: 'cm-h3' }, t('auditEvidenceTitle')),
        h('p', { className: 'cm-note' },
          fill(t('auditEvidenceCoverage'), {
            planned: fmt(coverage.plannedFiles),
            sent: fmt(coverage.sentFiles),
            processed: coverage.processedFiles === null || coverage.processedFiles === undefined ? '—' : fmt(coverage.processedFiles),
            sentSections: fmt(coverage.sentSections),
            processedSections: coverage.processedSections === null || coverage.processedSections === undefined ? '—' : fmt(coverage.processedSections),
          })
        ),
        h('p', { className: 'cm-note' },
          fill(t('auditEvidenceHypotheses'), {
            unique: fmt(evidence.uniqueCandidates),
            duplicates: fmt(evidence.duplicates),
          })
        ),
        h('p', { className: 'cm-note', role: 'status' }, fill(t('auditEvidenceSevere'), {
          totalSevere: fmt(severeItems.length),
          severe: fmt(severeConfirmed),
          verified: fmt(verified),
        })),
        verification.status === 'partial'
          ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' }, fill(t('auditEvidencePartial'), { reason: skippedReasonText || t(verification.rejected ? 'auditReviewRejected' : 'auditReviewIncomplete') }))
          : null,
        verified === 0 && questions.length > 0
          ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' }, t('auditEvidenceNoneConfirmed'))
          : null,
        parseErrors.length > 0
          ? h('p', { className: 'cm-note cm-audit-warn', role: 'alert' }, t('auditEvidenceParseError'))
          : null,
        verification.mode === 'review'
          ? h('p', { className: 'cm-note' },
              fill(t('auditEvidenceBuilt'), { mode: t('auditEvidenceReviewMode') }),
              ' · ',
              fill(t('auditEvidenceAttempts'), {
                attempts: fmt(verification.attempts),
                answered: fmt(verification.answered ?? verification.processed),
                rejected: fmt(verification.rejected),
                processed: fmt(verification.processed),
                remaining: fmt(verification.unanswered ?? verification.remaining),
                chars: fmt(verification.inputChars),
                seconds: String(Math.round((Number(verification.elapsedMs) || 0) / 100) / 10),
              }),
              verification.tokens !== null && verification.tokens !== undefined
                ? ` · ${fill(t('auditEvidenceTokens'), { tokens: String(verification.tokens) })}`
                : null,
              verification.status === 'skipped' && skippedReasonText
                ? ` · ${t('auditVerifySkipped')} ${skippedReasonText}`
                : null
            )
          : h('p', { className: 'cm-note' },
              fill(t('auditEvidenceBuilt'), { mode: t('auditEvidenceProgrammaticMode') }),
              verification.status === 'skipped' ? ` · ${skippedText}` : null
            ),
        items.length > 0 && main.length > 0
          ? h('div', { className: 'cm-evidence-group' },
              h('h4', { className: 'cm-h4' }, `${t('auditEvidenceMain')} (${fmt(main.length)})`),
              main.map(wrapCard)
            )
          : null,
        items.length === 0
          ? h('p', { className: 'cm-note', role: 'status' },
              t(evidence.structuredStatus === 'empty' || evidence.emptyList === true
                ? 'auditEvidenceEmptyList'
                : ((parseErrors.length > 0 || evidence.structuredStatus === 'error')
                  ? 'auditEvidenceParseBroken'
                  : (evidence.modelReportPresent ? 'auditEvidenceMissingBlock' : 'auditEvidenceNoStructured'))))
          : h('div', { className: 'cm-evidence-group' },
              h('h4', { className: 'cm-h4' }, `${t('auditEvidenceQuestions')} (${fmt(questions.length)})`),
              questions.length > 0
                ? questions.map(wrapCard)
                : h('p', { className: 'cm-note' }, t('auditEvidenceQuestionsEmpty'))
            ),
        items.length > 0
          ? h('details', { className: 'cm-evidence-collapsed' },
              h('summary', null, `${t('auditEvidenceCollapsed')} (${fmt(collapsed.length)})`),
              collapsed.length > 0 ? collapsed.map(wrapCard) : h('p', { className: 'cm-note' }, t('auditEvidenceCollapsedEmpty')),
              (Number(evidence.duplicates) || 0) > 0
                ? h('p', { className: 'cm-note' }, fill(t('auditEvidenceDuplicateNote'), { count: fmt(evidence.duplicates) }))
                : null,
              parseErrors.length > 0
                ? h('ul', { className: 'cm-evidence-problems' },
                    parseErrors.map((error, index) => h('li', { key: `parse-${index}` }, typeof error === 'string' ? error : (error.message || t('auditEvidenceProblem')))))
                : null
            )
          : null
      );
      return h(EvidenceBoundary, { t }, body);
    }

    function AuditDocumentView({
      text, sourceLabel, projectLabel, timeLabel, fileCount, onRate, anchorPrefix, t, formatCount, trustedFiles, emptyEvidence, cardsShown,
    }) {
      const [showFiles, setShowFiles] = useState(false);
      const filesTriggerRef = useRef(null);
      const filesListRef = useRef(null);
      const filesId = useUniqueId('audit-files');
      const filesListId = `${filesId}-list`;
      const toggleFiles = () => {
        const active = typeof document !== 'undefined' ? document.activeElement : null;
        const focusInside = Boolean(showFiles && active && filesListRef.current && typeof filesListRef.current.contains === 'function' && filesListRef.current.contains(active));
        setShowFiles(value => !value);
        if (focusInside && filesTriggerRef.current && typeof filesTriggerRef.current.focus === 'function') {
          const focusTrigger = () => {
            if (filesTriggerRef.current && typeof filesTriggerRef.current.focus === 'function') filesTriggerRef.current.focus();
          };
          if (typeof requestAnimationFrame === 'function') requestAnimationFrame(focusTrigger);
          else setTimeout(focusTrigger, 0);
        }
      };
      const doc = parseAuditDocument(cardsShown ? '' : text);
      if (emptyEvidence) doc.findingsIndex = -1;
      const scrollToFindings = () => {
        try {
          const target = document.getElementById(`cm-findings-${anchorPrefix}`);
          if (target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
            target.focus({ preventScroll: true });
          }
        } catch {}
      };
      const renderSection = (section, index) => {
        const isFindings = index === doc.findingsIndex;
        const isCoverage = index === doc.coverageIndex;
        const long = section.text.length > 2500 || section.text.split('\n').length > 45;
        const body = section.text
          ? h(ReportView, { text: section.text })
          : null;
        const heading = h('h3', { className: 'cm-audit-doc-heading' }, section.title);
        if (isCoverage && long) {
          return h('details', { key: `section-${index}`, className: 'cm-audit-doc-details' },
            h('summary', null, `${section.title}`),
            body
          );
        }
        return h('section', {
          key: `section-${index}`,
          id: isFindings ? `cm-findings-${anchorPrefix}` : undefined,
          tabIndex: isFindings ? -1 : undefined,
          className: cx('cm-audit-doc-section', isFindings && 'is-findings'),
        }, heading, body);
      };
      const verdictSection = doc.verdictIndex >= 0 ? doc.sections[doc.verdictIndex] : null;
      const otherIndexes = doc.sections.map((_, index) => index)
        .filter(index => index !== doc.verdictIndex);
      const trustedList = Array.isArray(trustedFiles)
        ? trustedFiles.filter(entry => entry && typeof entry.path === 'string' && entry.path.trim())
        : [];
      const listItems = trustedList.length > 0
        ? trustedList.map(entry => ({ path: entry.path, ranges: Array.isArray(entry.ranges) ? entry.ranges : [] }))
        : doc.files.map(item => ({ path: item, ranges: [] }));
      const listCount = Number.isFinite(fileCount) && fileCount >= 0 ? fileCount : listItems.length;
      const metaParts = [sourceLabel, projectLabel, timeLabel].filter(Boolean);
      return h('div', { className: 'cm-audit-doc' },
        sourceLabel && h('div', { className: 'cm-audit-doc-meta' },
          metaParts.map((part, index) => h('span', { key: index }, part)),
              Number.isFinite(fileCount) && fileCount >= 0
                ? h('span', null, fill(t('auditReportMetaFiles'), { count: formatCount(fileCount) }))
                : null
        ),
        onRate
          ? h('div', { className: 'cm-audit-doc-tools' },
              h('button', { type: 'button', className: 'cm-mini-btn', onClick: onRate }, t('auditReportRate'))
            )
          : null,
        verdictSection
          ? h('div', { className: 'cm-audit-doc-verdict' },
              h('h3', { className: 'cm-audit-doc-heading' }, verdictSection.title),
              verdictSection.text ? h(ReportView, { text: verdictSection.text }) : null
            )
          : null,
        (doc.findingsIndex >= 0 || listItems.length > 0)
          ? h('div', { className: 'cm-audit-doc-tools' },
              doc.findingsIndex >= 0
                ? h('button', {
                    type: 'button',
                    className: 'cm-btn cm-btn-primary',
                    onClick: scrollToFindings,
                  }, h(Icon, { name: 'arrow', size: 13 }), t('auditReportFindings'))
                : null,
              listItems.length > 0
                ? h('button', {
                    type: 'button',
                    ref: filesTriggerRef,
                    id: filesListId ? `${filesId}-trigger` : undefined,
                    className: 'cm-mini-btn',
                    'aria-expanded': showFiles,
                    'aria-controls': filesListId,
                    onClick: toggleFiles,
                  },
                    h('span', null, fill(t('auditReportFiles'), { count: formatCount(listCount) })),
                    h('span', { 'aria-hidden': 'true' }, showFiles ? '▴' : '▸'))
                : null
            )
          : null,
        listItems.length > 0
          ? h('div', {
              id: filesListId,
              ref: filesListRef,
              hidden: !showFiles,
              tabIndex: -1,
            },
              showFiles
                ? h('ul', { className: 'cm-audit-doc-files' },
                    listItems.map((item, index) => h('li', { key: index, title: item.path },
                      item.ranges.length > 0
                        ? fill(t('auditReportFileRanges'), { path: item.path, ranges: item.ranges.join(', ') })
                        : item.path)))
                : null)
          : null,
        doc.intro
          ? h('div', { className: 'cm-audit-doc-intro' }, h(ReportView, { text: doc.intro }))
          : null,
        otherIndexes.map(index => renderSection(doc.sections[index], index)),
        !cardsShown && doc.sections.length === 0 && !doc.intro
          ? h(ReportView, { text })
          : null
      );
    }

    function auditStatusOf(file) {
      if (!file || typeof file.status !== 'string') return 'new';
      return (file.status === 'audited' || file.status === 'changed') ? file.status : 'new';
    }

    function auditCoverageCounts(files) {
      const list = Array.isArray(files) ? files : [];
      const counts = { total: list.length, audited: 0, changed: 0, newCount: 0, remaining: 0 };
      for (const file of list) {
        const status = auditStatusOf(file);
        if (status === 'audited') counts.audited += 1;
        else if (status === 'changed') counts.changed += 1;
        else counts.newCount += 1;
      }
      counts.remaining = counts.changed + counts.newCount;
      return counts;
    }

    function filterAuditFiles(files, filter, query) {
      const list = Array.isArray(files) ? files : [];
      const needle = String(query ?? '').trim().toLowerCase();
      return list.filter((file) => {
        const status = auditStatusOf(file);
        if (filter === 'remaining' && status === 'audited') return false;
        if (filter === 'changed' && status !== 'changed') return false;
        if (filter === 'audited' && status !== 'audited') return false;
        return !needle || String(file.path).toLowerCase().includes(needle);
      });
    }

    function addAllWithinLimit(visibleFiles, selected, selectedChars, limit) {
      const next = { ...selected };
      let chars = selectedChars;
      let lastAdded = '';
      let added = 0;
      let blocked = 0;
      for (const file of visibleFiles) {
        if (next[file.path]) continue;
        if (chars + file.chars > limit) {
          blocked += 1;
          continue;
        }
        next[file.path] = true;
        chars += file.chars;
        lastAdded = file.path;
        added += 1;
      }
      const selectedVisible = visibleFiles.filter(file => next[file.path]).length;
      return { next, lastAdded, added, blocked, selectedVisible };
    }

    function addRangeWithinLimit(visibleFiles, selected, selectedChars, anchorPath, targetPath, limit) {
      const next = { ...selected };
      const anchorIndex = visibleFiles.findIndex(item => item.path === anchorPath);
      const targetIndex = visibleFiles.findIndex(item => item.path === targetPath);
      if (anchorIndex < 0 || targetIndex < 0) return { next, added: 0, blocked: 0, applied: false, stoppedAt: '' };
      const range = visibleFiles.slice(Math.min(anchorIndex, targetIndex), Math.max(anchorIndex, targetIndex) + 1);
      let chars = selectedChars;
      let added = 0;
      let blocked = 0;
      let stoppedAt = '';
      for (let index = 0; index < range.length; index += 1) {
        const item = range[index];
        if (next[item.path]) continue;
        if (chars + item.chars > limit) {
          blocked = range.slice(index).filter(candidate => !next[candidate.path]).length;
          stoppedAt = item.path;
          break;
        }
        next[item.path] = true;
        chars += item.chars;
        added += 1;
      }
      return { next, added, blocked, applied: true, stoppedAt };
    }

    function compactPath(value, maxLen = 56) {
      const full = String(value ?? '');
      if (full.length <= maxLen || maxLen < 12) return full;
      const parts = full.replace(/\\/g, '/').split('/').filter(Boolean);
      if (parts.length === 0) return full;
      const name = parts[parts.length - 1];
      if (parts.length === 1) {
        if (name.length <= maxLen) return full;
        const head = Math.max(2, Math.floor((maxLen - 1) / 2));
        const tail = Math.max(2, maxLen - 1 - head);
        return `${name.slice(0, head)}…${name.slice(-tail)}`;
      }
      if (name.length + 2 > maxLen) {
        const head = Math.max(2, Math.floor((maxLen - 1) / 2));
        const tail = Math.max(2, maxLen - 1 - head);
        return `${name.slice(0, head)}…${name.slice(-tail)}`;
      }
      const dirs = parts.slice(0, -1);
      // Keep the leading directory segments (project/distinguishing folders)
      // and the nearest trailing directory before the file name, collapsing
      // the middle. This keeps alpha/... and bravo/... distinguishable.
      let suffix = name;
      let suffixDirCount = 0;
      if (dirs.length > 0) {
        const lastDir = dirs[dirs.length - 1];
        if (lastDir.length + 1 + name.length + 2 <= maxLen) {
          suffix = `${lastDir}/${name}`;
          suffixDirCount = 1;
        }
      }
      const prefixBudget = maxLen - suffix.length - 3;
      const prefixDirs = suffixDirCount > 0 ? dirs.slice(0, -1) : dirs;
      const kept = [];
      let used = 0;
      for (let index = 0; index < prefixDirs.length; index += 1) {
        const segment = prefixDirs[index];
        const cost = segment.length + (kept.length > 0 ? 1 : 0);
        if (used + cost <= prefixBudget) {
          kept.push(segment);
          used += cost;
          continue;
        }
        // Preserve the distinguishing part of the first directory that does
        // not fit: keep its tail (e.g. "...-alpha" vs "...-bravo") instead of
        // dropping it and showing only the common leading folder.
        const avail = prefixBudget - (kept.length > 0 ? used + 1 : 0);
        if (avail >= 4) {
          const tail = Math.max(2, avail - 1);
          kept.push(`…${segment.length > tail ? segment.slice(-tail) : segment}`);
        }
        break;
      }
      if (kept.length === 0) return `…/${suffix}`;
      return `${kept.join('/')}/…/${suffix}`;
    }

    function formatLocalDateTime(value, localeTag) {
      const raw = String(value ?? '').trim();
      if (!raw) return '—';
      const language = localeTag === 'en' ? 'en' : (localeTag === 'zh' ? 'zh-CN' : 'ru');
      const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
      try {
        if (dateOnly) {
          const date = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
          return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric' })
            .format(date).replace(/\.$/, '').replace(' г.', '');
        }
        const date = new Date(raw);
        if (!Number.isFinite(date.getTime())) return raw;
        return new Intl.DateTimeFormat(language, {
          day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
        }).format(date).replace(/\.$/, '').replace(' г.', '');
      } catch {
        return raw;
      }
    }

    function calendarOrInstant(value, localeTag, options) {
      const raw = String(value ?? '').trim();
      if (!raw) return '—';
      const language = localeTag === 'en' ? 'en' : (localeTag === 'zh' ? 'zh-CN' : 'ru');
      const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
      try {
        if (dateOnly) {
          const date = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
          return new Intl.DateTimeFormat(language, options).format(date).replace(/\.$/, '').replace(' г.', '');
        }
        const date = new Date(raw);
        if (!Number.isFinite(date.getTime())) return raw;
        return new Intl.DateTimeFormat(language, options).format(date).replace(/\.$/, '').replace(' г.', '');
      } catch {
        return raw;
      }
    }

    function auditSectionMetaFromLines(rawLines) {
      const metas = [];
      let typed = false;
      let fence = null;
      let pending = null;
      for (const line of rawLines) {
        if (fence) {
          if (fenceCloses(line, fence)) fence = null;
          continue;
        }
        const open = fenceOpening(line);
        if (open) {
          fence = open;
          pending = null;
          continue;
        }
        const marker = /^\s*<!--\s*code-mentor-section:\s*(\{.*\})\s*-->\s*$/.exec(line);
        if (/^\s*<!--\s*code-mentor-section:/.test(line)) typed = true;
        if (marker) {
          try {
            const parsed = JSON.parse(marker[1]);
            const type = parsed && typeof parsed.type === 'string' ? parsed.type.trim().toLowerCase() : '';
            if (type) {
              pending = {
                type: type.slice(0, 40),
                id: typeof parsed.id === 'string' ? parsed.id.slice(0, 80) : '',
              };
            } else {
              pending = null;
            }
          } catch {
            pending = null;
          }
          continue;
        }
        const heading = /^##\s+(.*)$/.exec(line.trim());
        if (heading) {
          metas.push(pending);
          pending = null;
        } else if (line.trim()) {
          pending = null;
        }
      }
      return { metas, typed };
    }

    const LEGACY_VERDICT_TITLES = new Set([
      'вердикт', 'итог', 'итоги', 'вывод', 'выводы', 'результат', 'результат проверки',
      'заключение', 'verdict', 'conclusion', 'summary', 'result',
      '结论', '总结', '结果', '审计结论', '结论与建议', '判定',
    ]);
    const LEGACY_FINDINGS_TITLES = new Set([
      'находки', 'проблемы', 'ошибки', 'замечания', 'риски', 'находки и замечания',
      'проверка доказательств', 'критические замечания', 'находки и риски',
      'findings', 'finding', 'issues', 'problems', 'evidence check',
      '发现', '问题', '错误', '发现与问题', '发现与建议', '证据核查', '证据核验', '严重发现', '风险',
    ]);
    const LEGACY_COVERAGE_TITLES = new Set([
      'карта покрытия', 'покрытие', 'карта проверки', 'проверенные файлы',
      'файлы', 'coverage', 'file coverage', 'files',
      '覆盖地图', '覆盖范围', '覆盖', '已检查文件', '文件覆盖', '文件',
    ]);
    const LEGACY_DRAFT_TITLES = new Set([
      'черновик ответа модели (не входит в официальный вердикт)',
      'model draft response (not part of the official verdict)',
      '模型回复草稿（不计入正式结论）',
    ]);
    const OFFICIAL_SECTION_TYPES = new Set(['verdict', 'evidence', 'findings', 'coverage']);
    function auditSectionRole(title, meta) {
      if (meta) {
        if (meta.type === 'draft') return 'draft';
        if (meta.type === 'verdict') return 'verdict';
        if (meta.type === 'evidence' || meta.type === 'findings') return 'findings';
        if (meta.type === 'coverage') return 'coverage';
        return 'non-official';
      }
      const normalized = String(title ?? '').trim().replace(/[:.]+$/, '').replace(/\s+/g, ' ').toLowerCase();
      if (LEGACY_DRAFT_TITLES.has(normalized)) return 'draft';
      if (LEGACY_VERDICT_TITLES.has(normalized)) return 'verdict';
      if (LEGACY_FINDINGS_TITLES.has(normalized)) return 'findings';
      if (LEGACY_COVERAGE_TITLES.has(normalized)) return 'coverage';
      return 'section';
    }

    function recoveryMessage(state) {
      if (state.corrupt) return 'auditCorrupt';
      return state.blocking ? 'auditBlocked' : 'auditDeferred';
    }

    function isFilesServiceHeading(line) {
      return /^##\s+(?:Файлы,\s*переданные на проверку|Files submitted for review|提交审查的文件)\s*$/i.test(line.trim());
    }

    function auditBody(markdown) {
      const lines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');
      // Only the leading service block belongs to the envelope.
      const service = lines.findIndex(line => /^\s*(?:##\s|~~~|\x60\x60\x60|<!--\s*code-mentor-section:)/.test(line));
      if (service >= 0 && isFilesServiceHeading(lines[service])) {
        for (let i = service + 1; i < lines.length; i++) {
          if (lines[i].trim() === '---') return lines.slice(i + 1);
          if (/^\s*(?:##\s|~~~|\x60\x60\x60|<!--\s*code-mentor-section:)/.test(lines[i])) break;
        }
      }
      return lines;
    }

    function parseAuditDocument(markdown) {
      const rawMarkdown = String(markdown ?? '').replace(/\r\n/g, '\n');
      const body = auditBody(rawMarkdown);
      const { metas: sectionMetas, typed: typedMode } = auditSectionMetaFromLines(
        stripServiceMarkers(body.join('\n'), true).split('\n'));
      const lines = stripServiceMarkers(typedMode ? body.join('\n') : rawMarkdown).split('\n');
      let serviceStart = -1;
      let fence = null;
      for (let index = 0; !typedMode && index < lines.length; index += 1) {
        if (fence) {
          if (fenceCloses(lines[index], fence)) fence = null;
          continue;
        }
        const open = fenceOpening(lines[index]);
        if (open) {
          fence = open;
          continue;
        }
        if (!fence && isFilesServiceHeading(lines[index])) {
          serviceStart = index;
          break;
        }
      }
      const files = [];
      let metaText = '';
      let bodyLines = lines;
      let structured = false;
      if (serviceStart >= 0) {
        structured = true;
        let index = serviceStart + 1;
        for (; index < lines.length; index += 1) {
          const trimmed = lines[index].trim();
          if (/^---\s*$/.test(trimmed)) break;
          if (/^##\s+/.test(trimmed)) break;
          const item = /^\s*[-*]\s+(.*)$/.exec(lines[index]);
          if (item) files.push(item[1].replace(/`/g, '').trim());
        }
        if (index < lines.length && /^---\s*$/.test(lines[index].trim())) index += 1;
        metaText = lines.slice(0, serviceStart).join('\n');
        bodyLines = lines.slice(index);
      }
      let first = 0;
      while (first < bodyLines.length && !bodyLines[first].trim()) first += 1;
      if (first < bodyLines.length && /^<!--.*-->$/.test(bodyLines[first].trim())) {
        bodyLines = bodyLines.slice(first + 1);
        first = 0;
        while (first < bodyLines.length && !bodyLines[first].trim()) first += 1;
      }
      if (first < bodyLines.length && /^#\s+/.test(bodyLines[first].trim())) {
        bodyLines = bodyLines.slice(first + 1);
      } else if (first > 0) {
        bodyLines = bodyLines.slice(first);
      }
      const intro = [];
      const sections = [];
      let current = null;
      fence = null;
      for (const line of bodyLines) {
        if (fence) {
          if (current) current.lines.push(line);
          else intro.push(line);
          if (fenceCloses(line, fence)) fence = null;
          continue;
        }
        const open = fenceOpening(line);
        if (open) {
          fence = open;
          if (current) current.lines.push(line);
          else intro.push(line);
          continue;
        }
        const heading = /^##\s+(.*)$/.exec(line.trim());
        if (heading) {
          current = { title: heading[1].trim(), lines: [] };
          sections.push(current);
        } else if (current) {
          current.lines.push(line);
        } else {
          intro.push(line);
        }
      }
      const resolvedSections = [];
      const seen = new Set();
      for (const [index, section] of sections.entries()) {
        const meta = sectionMetas[index];
        if (meta && (seen.has(meta.id) || (meta.id !== meta.type && !meta.id.startsWith(meta.type + '-')))) continue;
        if (meta) seen.add(meta.id);
        const role = auditSectionRole(section.title, meta);
        if (typedMode && (!meta || !OFFICIAL_SECTION_TYPES.has(meta.type))) continue;
        if (role === 'draft' || role === 'non-official') continue;
        resolvedSections.push({
          title: section.title,
          text: section.lines.join('\n').trim(),
          type: meta ? meta.type : null,
          id: meta ? meta.id : '',
          role,
        });
      }
      const verdictIndex = resolvedSections.findIndex(section => section.role === 'verdict');
      const findingsIndex = resolvedSections.findIndex(section => section.role === 'findings');
      const coverageIndex = resolvedSections.findIndex(section => section.role === 'coverage');
      return {
        structured,
        files,
        metaText,
        intro: typedMode ? '' : intro.join('\n').trim(),
        sections: resolvedSections,
        verdictIndex,
        findingsIndex,
        coverageIndex,
        typed: typedMode,
      };
    }

    function officialAuditExport(markdown, evidenceMarkdown) {
      // Validated snapshots are authoritative even if the Markdown body was edited.
      if (evidenceMarkdown) return stripServiceMarkers(evidenceMarkdown).trim();
      const rawMarkdown = String(markdown ?? '').replace(/\r\n/g, '\n');
      const parsed = parseAuditDocument(rawMarkdown);
      const hasSectionMarkers = parsed.typed;
      const cleaned = stripServiceMarkers(rawMarkdown);
      if (!hasSectionMarkers) {
        // Legacy documents without typed markers keep their original text,
        // except an explicitly marked draft section which is never official.
        const output = [];
        let fence = null;
        let skippingDraft = false;
        let skippingService = false;
        for (const line of cleaned.split('\n')) {
          if (fence) {
            if (!skippingDraft && !skippingService) output.push(line);
            if (fenceCloses(line, fence)) fence = null;
            continue;
          }
          const open = fenceOpening(line);
          if (open) {
            fence = open;
            if (!skippingDraft && !skippingService) output.push(line);
            continue;
          }
          if (skippingService) {
            if (/^\s*---\s*$/.test(line)) {
              skippingService = false;
              if (!skippingDraft) output.push(line);
            }
            continue;
          }
          const heading = /^##\s+(.*)$/.exec(line.trim());
          if (heading) {
            const normalized = heading[1].trim().replace(/[:.]+$/, '').replace(/\s+/g, ' ').toLowerCase();
            if (normalized === 'файлы, переданные на проверку') {
              skippingDraft = false;
              skippingService = true;
              continue;
            }
            skippingDraft = LEGACY_DRAFT_TITLES.has(normalized);
            if (!skippingDraft) output.push(line);
            continue;
          }
          if (!skippingDraft) output.push(line);
        }
        return output.join('\n');
      }
      return parsed.sections.map(section =>
        ['## ' + section.title, section.text].join('\n\n')).join('\n\n');
    }

    function makeDateFormatter(localeTag) {
      return value => calendarOrInstant(value, localeTag, { day: 'numeric', month: 'short' });
    }

    function SidebarIcon({ size = 16, active } = {}) {
      return h('svg', {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: active ? 2 : 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
      },
        h('path', { key: 'cap', d: 'M2.6 9.2 12 4.2l9.4 5L12 14.2 2.6 9.2Z' }),
        h('path', { key: 'brim', d: 'M6.4 11.7v4.2c1.5 1.6 3.4 2.5 5.6 2.5s4.1-.9 5.6-2.5v-4.2' }),
        h('path', { key: 'tassel', d: 'M21.4 9.2v5.4' })
      );
    }

    function Icon({ name, size = 16, className }) {
      const common = {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
        focusable: 'false',
        className,
      };
      const paths = {
        play: [h('path', { key: 'p', d: 'M8 5.5v13l11-6.5L8 5.5Z', fill: 'currentColor', stroke: 'none' })],
        refresh: [
          h('path', { key: 'a', d: 'M20 11a8 8 0 0 0-14.7-4.3L4 8' }),
          h('path', { key: 'b', d: 'M4 4v4h4' }),
          h('path', { key: 'c', d: 'M4 13a8 8 0 0 0 14.7 4.3L20 16' }),
          h('path', { key: 'd', d: 'M20 20v-4h-4' }),
        ],
        arrow: [h('path', { key: 'p', d: 'M5 12h14M13 6l6 6-6 6' })],
        copy: [
          h('rect', { key: 'r', x: 9, y: 9, width: 11, height: 11, rx: 2 }),
          h('path', { key: 'p', d: 'M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1' }),
        ],
        check: [h('path', { key: 'p', d: 'm5 12.5 4.5 4.5L19 7' })],
        alert: [
          h('path', { key: 'p', d: 'M12 4 2.8 20h18.4L12 4Z' }),
          h('path', { key: 'l', d: 'M12 10v4' }),
          h('circle', { key: 'c', cx: 12, cy: 17, r: 0.7, fill: 'currentColor', stroke: 'none' }),
        ],
        spark: [
          h('path', { key: 'a', d: 'm12 3 1.6 4.9L18.5 9.5l-4.9 1.6L12 16l-1.6-4.9L5.5 9.5l4.9-1.6L12 3Z' }),
          h('path', { key: 'b', d: 'm19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z' }),
        ],
        chat: [
          h('path', { key: 'p', d: 'M20 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-4 2v-4.8A7.5 7.5 0 0 1 11.5 4h1A7.5 7.5 0 0 1 20 11.5Z' }),
        ],
        target: [
          h('circle', { key: 'c1', cx: 12, cy: 12, r: 8 }),
          h('circle', { key: 'c2', cx: 12, cy: 12, r: 3.2 }),
          h('path', { key: 'p', d: 'M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22' }),
        ],
        review: [
          h('path', { key: 'a', d: 'M7 4h10a2 2 0 0 1 2 2v12.5L14.5 16H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z' }),
          h('path', { key: 'b', d: 'M8.5 8.5h7M8.5 11.5h4.5' }),
        ],
        clock: [
          h('circle', { key: 'c', cx: 12, cy: 12, r: 8.5 }),
          h('path', { key: 'p', d: 'M12 7.5V12l3 2' }),
        ],
        chart: [
          h('path', { key: 'a', d: 'M4 19.5V4.5M4 19.5h16' }),
          h('path', { key: 'b', d: 'm7 15 3.5-4 3 2.5L18 8' }),
        ],
        book: [
          h('path', { key: 'a', d: 'M4.5 5.5A2.5 2.5 0 0 1 7 4h12.5v14.5H7a2.5 2.5 0 0 0-2.5 2V5.5Z' }),
          h('path', { key: 'b', d: 'M4.5 18.5A2.5 2.5 0 0 1 7 16h12.5' }),
        ],
        x: [h('path', { key: 'p', d: 'm6 6 12 12M18 6 6 18' })],
        file: [
          h('path', { key: 'p', d: 'M6.5 3.5h7L18 8v12.5H6.5V3.5Z' }),
          h('path', { key: 'b', d: 'M13.5 3.5V8H18' }),
        ],
        folder: [
          h('path', { key: 'p', d: 'M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11Z' }),
        ],
        trash: [
          h('path', { key: 'a', d: 'M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13' }),
          h('path', { key: 'b', d: 'M10 10.5v6M14 10.5v6' }),
        ],
        stop: [h('rect', { key: 'r', x: 6.5, y: 6.5, width: 11, height: 11, rx: 1.5, fill: 'currentColor', stroke: 'none' })],
        bolt: [h('path', { key: 'p', d: 'm13.5 3-8 11h6l-1 7 8-11h-6l1-7Z' })],
        code: [
          h('path', { key: 'a', d: 'm8.5 7-5 5 5 5M15.5 7l5 5-5 5' }),
          h('path', { key: 'b', d: 'm13.5 4.5-3 15' }),
        ],
        undo: [
          h('path', { key: 'a', d: 'M4 9h10a5 5 0 0 1 0 10h-4' }),
          h('path', { key: 'b', d: 'M8 5 4 9l4 4' }),
        ],
      };
      return h('svg', common, ...(paths[name] || []));
    }

    function Chart({ trend, checks = false, t, formatDate, formatDateTime, formatScore, projectLabel }) {
      const [hover, setHover] = useState(null);
      useEffect(() => {
        setHover(null);
      }, [trend]);
      const chartElement = useRef(null);
      const [width, setWidth] = useState(700);
      useEffect(() => {
        if (!checks || !chartElement.current || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
        observer.observe(chartElement.current);
        return () => observer.disconnect();
      }, [checks]);
      const W = width;
      const H = checks ? Math.min(250, Math.max(180, W * 0.4)) : 250;
      const L = 32;
      const R = 16;
      const T = 14;
      const B = 30;
      const plotW = W - L - R;
      const plotH = H - T - B;
      const count = trend.length;
      const xFor = index => (count <= 1 ? L + plotW / 2 : L + (index / (count - 1)) * plotW);
      const yFor = value => T + (1 - value / 10) * plotH;
      const series = [
        { key: 'mentor', color: checks ? 'var(--cm-check-accent)' : 'var(--dsw-alias-brand-primary)', label: checks ? t('checkScores') : t('legendMentor'), values: trend.map(point => point.mentor) },
        { key: 'learner', color: 'var(--cm-text-success)', label: t('legendLearner'), values: trend.map(point => point.learner) },
      ].filter(item => item.values.some(value => value !== null && value !== undefined));
      const hasPoints = series.length > 0;
      const paths = series.map(item => {
        const segments = [];
        let current = [];
        item.values.forEach((value, index) => {
          if (value === null || value === undefined) {
            if (current.length) {
              segments.push(current);
              current = [];
            }
          } else {
            current.push([xFor(index), yFor(value)]);
          }
        });
        if (current.length) segments.push(current);
        return segments.map(segment => segment.map((point, index) => `${index === 0 ? 'M' : 'L'}${point[0].toFixed(1)} ${point[1].toFixed(1)}`).join(' '));
      });
      const active = hover === null ? null : trend[hover];
      const scoreText = value => (value === null || value === undefined
        ? t('noScoreShort')
        : formatScore(value));
      const timeLabel = point => formatDateTime(point.ts || point.date);
      const pointLabel = point => checks
        ? [scoreText(point.mentor), point.source, timeLabel(point), projectLabel(point.project), point.topic].filter(Boolean).join(' · ') : `${timeLabel(point)} · ${projectLabel ? projectLabel(point.project) : point.project} · ${point.topic} · ${t('legendMentor')} ${scoreText(point.mentor)} · ${t('legendLearner')} ${scoreText(point.learner)}`;
      const ticks = [0, 2, 4, 6, 8, 10];
      const xLabelStep = checks && W < 480 ? Math.max(1, count - 1) : count <= 4 ? 1 : 2;
      const dates = trend.map(point => formatDate(point.date));
      const tickLabel = index => {
        const date = dates[index];
        return dates.indexOf(date) === dates.lastIndexOf(date) ? date : date + ' · №' + (index + 1);
      };
      return h('div', { className: 'cm-chart', ref: chartElement },
        h('div', { className: 'cm-chart-head' },
          h('div', null,
            h('h2', { className: 'cm-h2' }, t(checks ? 'checkScores' : 'chartTitle')),
            h('p', { className: 'cm-sub' }, t('chartSubtitle'))
          ),
          !checks && h('div', { className: 'cm-legend' }, series.map(item =>
            h('span', { key: item.key, className: 'cm-legend-item' },
              h('span', { className: 'cm-legend-dot', style: { background: item.color } }),
              item.label
            )
          ))
        ),
        h('div', { className: 'cm-chart-hover', 'aria-hidden': 'true' },
          active && hasPoints
            ? h('span', null, pointLabel(active))
            : h('span', { className: 'cm-faint' }, hasPoints ? t('chartHint') : '')
        ),
        !hasPoints
          ? h(React.Fragment, null,
              h('div', { className: 'cm-chart-empty' }, t(!checks && !trend.length ? 'studyHint' : 'chartEmpty')),
              trend.length > 0 ? h('ul', { className: 'cm-unrated-list' },
                trend.map((point, index) => {
                  const label = pointLabel(point);
                  return h('li', {
                    key: index,
                    tabIndex: 0,
                    'aria-label': label,
                  }, label);
                })
              ) : null
            )
          : h('svg', { className: 'cm-chart-svg', viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': t(checks ? 'checkScores' : 'chartTitle') },
              h('g', { key: 'grid' },
                ticks.map(tick => {
                  const y = yFor(tick);
                  return h(React.Fragment, { key: tick },
                    h('line', { x1: L, x2: W - R, y1: y, y2: y, stroke: 'var(--dsw-alias-border-l1)', strokeWidth: 1 }),
                    h('text', { className: 'cm-axis-text', x: L - 8, y: y + 3, textAnchor: 'end' }, String(tick))
                  );
                })
              ),
              h('g', { key: 'xlabels' },
                trend.map((point, index) =>
                  (index % xLabelStep === 0 || index === count - 1)
                    ? h('text', { key: index, className: 'cm-axis-text cm-xlabel', x: xFor(index), y: H - 8, textAnchor: count === 1 ? 'middle' : index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle' }, tickLabel(index))
                    : null
                )
              ),
              series.map((item, seriesIndex) =>
                h('g', { key: item.key },
                  paths[seriesIndex].map((d, index) =>
                    h('path', { key: index, d, fill: 'none', stroke: item.color, strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round' })
                  )
                )
              ),
              trend.map((point, index) =>
                series.map((item, seriesIndex) => {
                  const value = item.values[index];
                  if (value === null || value === undefined) return null;
                  const x = xFor(index);
                  const y = yFor(value);
                  const isActive = hover === index;
                  return h('g', { key: `${item.key}-${index}` },
                    h('circle', {
                      cx: x,
                      cy: y,
                      r: isActive ? 5 : 3.8,
                      fill: isActive ? item.color : 'var(--dsw-alias-bg-layer-1)',
                      stroke: item.color,
                      strokeWidth: 2.2,
                      pointerEvents: 'none',
                    })
                  );
                })
              ),
              trend.map((point, index) => {
                const x = xFor(index);
                const label = pointLabel(point);
                return h('rect', {
                  key: `hit-${index}`,
                  className: 'cm-hit',
                  x: Math.max(0, x - 12),
                  y: T,
                  width: 24,
                  height: plotH,
                  fill: 'transparent',
                  tabIndex: 0,
                  role: 'img',
                  'aria-label': label,
                  onMouseEnter: () => setHover(index),
                  onMouseLeave: () => setHover(current => (current === index ? null : current)),
                  onFocus: () => setHover(index),
                  onBlur: () => setHover(null),
                });
              })
            )
      );
    }

    function SidebarButton(owner) {
      return h(SidebarIcon, { size: owner && owner.size ? owner.size : 16, active: Boolean(owner && owner.active) });
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.get('locale');
        let bound = null;

        if (locale) {
          ctx.effect(() => locale.register(NS, DICT), 'code-mentor: dictionaries');
          bound = locale.bind(NS);
        }

        function browserLocaleTag() {
          try {
            const nav = typeof navigator === 'undefined' ? null : navigator;
            const list = nav
              ? (Array.isArray(nav.languages) && nav.languages.length ? nav.languages : [nav.language])
              : [];
            for (const item of list || []) {
              const tag = String(item || '').toLowerCase();
              if (tag.startsWith('ru')) return 'ru';
              if (tag.startsWith('zh')) return 'zh';
              if (tag.startsWith('en')) return 'en';
            }
          } catch {
            // fall through to the default locale
          }
          return 'en';
        }

        function currentLocaleTag() {
          if (!locale) return browserLocaleTag();
          try {
            const snapshot = typeof locale.getSnapshot === 'function' ? locale.getSnapshot() : locale.getLocale();
            const active = snapshot && typeof snapshot === 'object' ? snapshot.active : snapshot;
            const tag = String(active || 'en').toLowerCase();
            if (tag.startsWith('ru')) return 'ru';
            if (tag.startsWith('zh')) return 'zh';
            return 'en';
          } catch {
            return browserLocaleTag();
          }
        }

        function t(key) {
          let value;
          if (bound) {
            try {
              value = bound(key);
            } catch {
              value = undefined;
            }
          }
          if (typeof value === 'string' && value !== '' && value !== key) return value;
          return DICT[currentLocaleTag()][key] ?? DICT.en[key] ?? key;
        }

        const formatDate = value => makeDateFormatter(currentLocaleTag())(value);
        const formatDateTime = value => formatLocalDateTime(value, currentLocaleTag());
        const formatDecimal = value => {
          if (value === null || value === undefined || value === '') return '—';
          const number = Number(value);
          if (!Number.isFinite(number)) return '—';
          const textValue = number.toFixed(6).replace(/\.?0+$/, '');
          return currentLocaleTag() === 'ru' ? textValue.replace('.', ',') : textValue;
        };
        const formatScore = value => {
          return formatDecimal(value);
        };
        const formatAvg = value => {
          return formatDecimal(value);
        };
        const formatInt = value => {
          try {
            const tag = currentLocaleTag();
            return new Intl.NumberFormat(tag === 'en' ? 'en-US' : (tag === 'zh' ? 'zh-CN' : 'ru-RU')).format(Number(value) || 0);
          } catch {
            return String(Number(value) || 0);
          }
        };

        function kindText(kind) {
          if (!kind) return '';
          const safe = String(kind).replace(/[^a-zA-Z0-9-]/g, '').toLowerCase();
          const key = `kind_${safe.replace(/-/g, '_')}`;
          const value = t(key);
          return value !== key ? value : String(kind);
        }

        function kindClass(kind) {
          return String(kind || 'unknown').replace(/[^a-zA-Z0-9-]/g, '').toLowerCase().replace(/-/g, '_');
        }

        const promptCheck = item => fill(t('promptCheck'), {
          topic: item.topic,
          project: projectName(item.project, t),
        });
        const promptClarify = item => fill(t('promptClarify'), {
          topic: item.topic,
          project: projectName(item.project, t),
          unclear: item.unclear || '',
        });
        const promptAuditTopic = item => fill(t('promptAuditTopic'), {
          topic: item.topic,
          project: projectName(item.project, t),
        });

        const AI_API = '/api/code-mentor/ai';
        const MODEL_SETTINGS_API = '/api/code-mentor/model-settings';
        const PROJECTS_API = '/api/code-mentor/projects';
        const PROJECT_FILES_API = '/api/code-mentor/project-files';
        const AUDIT_API = '/api/code-mentor/audit';
        const AUDITS_API = '/api/code-mentor/audits';
        const AUDIT_FILE_API = '/api/code-mentor/audit-file';
        const AUDIT_RATE_API = '/api/code-mentor/audit-rate';
        const AUDIT_DELETE_API = '/api/code-mentor/audit-delete';
        const REBUILD_API = '/api/code-mentor/rebuild-dashboard';
        const RETRY_CLEANUP_API = '/api/code-mentor/retry-cleanup';
        const CODE_WORK_KINDS = ['audit', 'review', 'code-review', 'improvement'];
        const isCodeWorkKind = kind => CODE_WORK_KINDS.includes(String(kind || '').toLowerCase().replace(/_/g, '-'));
        const isCodeWorkRecord = item => Boolean(item && (item.codeWork === true || isCodeWorkKind(item.kind)));
        const linkReasonKey = (status, reason) => {
          const value = String(status || '').toLowerCase();
          if (value === 'ambiguous' || reason === 'ambiguous') return 'auditLinkAmbiguous';
          if (value === 'conflict' || reason === 'conflict') return 'auditLinkConflict';
          if (value === 'none' || reason === 'missing' || reason === 'no-explicit-link' || reason === 'unavailable') return 'auditLinkMissing';
          return '';
        };

        // Survives tab switches: the panel is unmounted when the user opens a chat
        // or another sidebar page, but this closure stays alive inside the plugin.
        const wbStore = new Map();
        const wbRuntime = { stream: null, toastTimer: null };
        const auditStore = new Map();
        const auditRuntime = {
          controller: null, projectsSeq: 0, filesSeq: 0, historySeq: 0, reportSeq: 0, runSeq: 0, toastTimer: null,
          viewSeq: 0,
        };

        function writeStored(store, key, next) {
          let entry = store.get(key);
          if (!entry) {
            entry = { value: undefined, listeners: new Set() };
            store.set(key, entry);
          }
          const nextValue = typeof next === 'function' ? next(entry.value) : next;
          entry.value = nextValue;
          for (const listener of [...entry.listeners]) {
            try { listener(); } catch {}
          }
          return nextValue;
        }

        function useStoredValue(store, key, initialValue) {
          const [initial] = useState(() => {
            const existing = store.get(key);
            if (existing && Object.prototype.hasOwnProperty.call(existing, 'value')) return existing.value;
            const next = typeof initialValue === 'function' ? initialValue() : initialValue;
            store.set(key, { value: next, listeners: new Set() });
            return next;
          });
          const [, forceRender] = useState(0);
          const keyRef = useRef(key);
          keyRef.current = key;
          useEffect(() => {
            const entry = store.get(key);
            if (!entry) return undefined;
            const listener = () => forceRender(value => value + 1);
            entry.listeners.add(listener);
            listener();
            return () => { entry.listeners.delete(listener); };
          }, [key]);
          const setStored = useCallback((next) => {
            writeStored(store, keyRef.current, next);
          }, []);
          const entry = store.get(key);
          const value = entry && Object.prototype.hasOwnProperty.call(entry, 'value') ? entry.value : initial;
          return [value, setStored];
        }

        function modelEffortText(record) {
          if (!record) return '';
          const source = record.reasoningEffortSource;
          const name = record.reasoningEffortName || record.reasoningEffort || '';
          if (source === 'explicit') return name;
          if (source === 'provider-default') return name ? `${t('modelEffortDefault')} (${name})` : t('modelEffortDefault');
          if (source === 'unsupported') return t('modelEffortUnsupported');
          if (source === 'unknown') return t('modelEffortUnknown');
          return '';
        }

        function modelRecordLine(record) {
          if (!record || typeof record !== 'object') return '';
          const provider = record.providerName || record.provider || '';
          const model = record.modelName || record.model || '';
          if (!provider && !model) return '';
          const parts = [];
          if (provider) parts.push(provider);
          if (model) parts.push(model);
          const effort = modelEffortText(record);
          if (effort) parts.push(`${t('modelEffort')}: ${effort}`);
          return parts.join(' · ');
        }

        function modelEffectiveLine(effective, onceTag) {
          const line = modelRecordLine(effective);
          if (!line) return '';
          const tag = effective.source === 'dsh'
            ? t('modelInheritedTag')
            : effective.source === 'saved'
              ? t('modelSavedTag')
              : effective.source === 'once'
                ? (onceTag || t('modelOnceTag'))
                : '';
          return tag ? `${line} (${tag})` : line;
        }

        function previewModelSelection(payload, selection) {
          const unavailable = (provider, model, issue) => ({
            status: 'unavailable',
            source: 'once',
            provider: provider ? provider.id : null,
            providerName: provider ? provider.name || provider.id : null,
            model: model ? model.id : null,
            modelName: model ? model.name || model.id : null,
            reasoningEffort: null,
            reasoningEffortName: null,
            reasoningEffortSource: 'unknown',
            issue,
          });
          const base = selection && selection.provider && selection.model ? selection : null;
          if (!base) return unavailable(null, null, 'invalid-model-selection');
          const catalog = payload && payload.catalog;
          if (!catalog || catalog.available !== true) {
            return unavailable({ id: base.provider, name: base.provider }, { id: base.model, name: base.model }, 'selection-catalog-unavailable');
          }
          const provider = (Array.isArray(catalog.providers) ? catalog.providers : []).find(item => item.id === base.provider) || null;
          if (!provider) {
            return unavailable({ id: base.provider, name: base.provider }, { id: base.model, name: base.model }, 'selection-provider-unavailable');
          }
          const model = (Array.isArray(provider.models) ? provider.models : []).find(item => item.id === base.model) || null;
          if (!model) return unavailable(provider, { id: base.model, name: base.model }, 'selection-model-unavailable');
          const explicit = base.reasoningEffort !== undefined && base.reasoningEffort !== null && base.reasoningEffort !== '';
          const efforts = model.reasoning && Array.isArray(model.reasoning.efforts) ? model.reasoning.efforts : [];
          let reasoning;
          if (explicit) {
            if (!model.reasoning) return unavailable(provider, model, 'selection-effort-unsupported');
            const entry = efforts.find(item => item.id === base.reasoningEffort);
            if (!entry) return unavailable(provider, model, 'selection-effort-unavailable');
            reasoning = { effort: base.reasoningEffort, name: entry.name || base.reasoningEffort, source: 'explicit' };
          } else if (model.reasoning) {
            const preferred = efforts.find(item => item.id === model.reasoning.defaultEffort);
            reasoning = { effort: null, name: preferred ? preferred.name || preferred.id : null, source: 'provider-default' };
          } else {
            reasoning = { effort: null, name: null, source: 'unsupported' };
          }
          return {
            status: 'ready',
            source: 'once',
            provider: provider.id,
            providerName: provider.name || provider.id,
            model: model.id,
            modelName: model.name || model.id,
            reasoningEffort: reasoning.effort,
            reasoningEffortName: reasoning.name,
            reasoningEffortSource: reasoning.source,
            issue: null,
          };
        }

        function modelIssueText(issue) {
          switch (issue) {
            case 'dsh-selection-missing': return t('modelIssueDshMissing');
            case 'preference-missing': return t('modelIssuePreferenceMissing');
            case 'selection-preference-missing': return t('modelIssuePreferenceMissing');
            case 'model-selection-changed': return t('modelSelectionChanged');
            case 'model-preference-invalid': return t('modelPreferenceInvalid');
            case 'catalog-unavailable': return t('modelIssueCatalog');
            case 'selection-catalog-unavailable': return t('modelIssueCatalog');
            case 'provider-unavailable': return t('modelIssueProvider');
            case 'selection-provider-unavailable': return t('modelIssueProvider');
            case 'model-unavailable': return t('modelIssueModel');
            case 'selection-model-unavailable': return t('modelIssueModel');
            case 'reasoning-unsupported': return t('modelIssueEffortUnsupported');
            case 'selection-effort-unsupported': return t('modelIssueEffortUnsupported');
            case 'reasoning-unavailable': return t('modelIssueEffort');
            case 'selection-effort-unavailable': return t('modelIssueEffort');
            case 'service-unavailable': return t('modelIssueService');
            case 'model-preferences-unavailable': return t('modelIssueService');
            case 'model-settings-unavailable': return t('modelIssueService');
            case 'ai-unavailable': return t('modelIssueService');
            case 'invalid-model-selection': return t('modelIssueGeneric');
            default: return t('modelIssueGeneric');
          }
        }

        function modelRunLine(record) {
          const line = modelRecordLine(record);
          return line ? fill(t('modelDuringRun'), { model: line }) : '';
        }

        const modelOnceByScope = new Map();
        function modelOnceScopeKey(scope, project, projectPath) {
          if (scope === 'fragments') return 'fragments';
          const identity = String(projectPath || project || '').trim();
          return identity ? `project:${identity}` : 'project:none';
        }
        function clearModelOnceSelections() {
          modelOnceByScope.clear();
        }
        function modelExpectations(record) {
          if (!record || typeof record !== 'object' || !record.provider || !record.model) return {};
          return {
            provider: record.provider,
            model: record.model,
            reasoningEffort: record.reasoningEffort === undefined || record.reasoningEffort === null || record.reasoningEffort === ''
              ? null
              : record.reasoningEffort,
          };
        }
        function sameModelEffective(left, right) {
          if (!left || !right) return false;
          return left.status === right.status
            && left.provider === right.provider
            && left.model === right.model
            && (left.reasoningEffort ?? null) === (right.reasoningEffort ?? null)
            && (left.reasoningEffortSource || '') === (right.reasoningEffortSource || '');
        }

        function modelSelectionFor(payload, runOnce) {
          if (runOnce && runOnce.provider && runOnce.model) {
            return {
              mode: 'once',
              provider: runOnce.provider,
              model: runOnce.model,
              ...(runOnce.reasoningEffort ? { reasoningEffort: runOnce.reasoningEffort } : {}),
            };
          }
          if (payload && payload.preference) {
            return { mode: 'saved', ...modelExpectations(payload.preference) };
          }
          return {
            mode: 'inherit',
            ...modelExpectations(payload && payload.dsh ? payload.dsh.selection : null),
          };
        }

        function modelEffectiveFor(payload, runOnce) {
          if (runOnce) return previewModelSelection(payload, runOnce);
          return payload && payload.effective ? payload.effective : null;
        }

        function modelSelectionSignature(selection) {
          return JSON.stringify(selection || { mode: 'inherit' });
        }

        function useModelSettings({ scope = 'fragments', project = '', projectPath = '', enabled = true } = {}) {
          const scopeKey = modelOnceScopeKey(scope, project, projectPath);
          const [state, setState] = useState({ scopeKey: '', loading: Boolean(enabled), saving: false, payload: null, error: '', stale: false });
          const [runOnceEntry, setRunOnceEntry] = useState(() => ({
            key: scopeKey,
            value: modelOnceByScope.get(scopeKey) || null,
          }));
          const seqRef = useRef(0);
          const busyRef = useRef(false);
          const scopeRef = useRef({ project, projectPath, scopeKey });
          scopeRef.current = { project, projectPath, scopeKey };
          const runOnce = runOnceEntry.key === scopeKey
            ? runOnceEntry.value
            : (modelOnceByScope.get(scopeKey) || null);
          const setRunOnce = useCallback((value) => {
            const key = scopeRef.current.scopeKey;
            if (value) modelOnceByScope.set(key, value);
            else modelOnceByScope.delete(key);
            setRunOnceEntry({ key, value: value || null });
          }, []);

          useEffect(() => {
            if (runOnceEntry.key === scopeKey) return;
            modelOnceByScope.delete(runOnceEntry.key);
            setRunOnceEntry({ key: scopeKey, value: modelOnceByScope.get(scopeKey) || null });
          }, [scopeKey, runOnceEntry.key]);

          const load = useCallback(async (options = {}) => {
            if (!enabled) {
              seqRef.current += 1;
              busyRef.current = false;
              setState({ scopeKey, loading: false, saving: false, payload: null, error: '', stale: false });
              return null;
            }
            const seq = ++seqRef.current;
            busyRef.current = true;
            setState(prev => ({
              scopeKey,
              loading: true,
              saving: false,
              payload: prev.scopeKey === scopeKey ? prev.payload : null,
              error: prev.scopeKey === scopeKey ? prev.error : '',
              stale: prev.scopeKey === scopeKey ? prev.stale : false,
            }));
            try {
              const params = new URLSearchParams();
              if (project) params.set('project', project);
              if (projectPath) params.set('projectPath', projectPath);
              const query = params.toString();
              const response = await fetch(query ? `${MODEL_SETTINGS_API}?${query}` : MODEL_SETTINGS_API, {
                method: 'GET',
                headers: { accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
              });
              let payload = null;
              try { payload = await response.json(); } catch {}
              if (!response.ok) {
                const message = payload && typeof payload.message === 'string' && payload.message ? payload.message : t('modelSettingsLoadError');
                throw new Error(message);
              }
              if (!payload || typeof payload !== 'object' || !payload.effective) throw new Error(t('modelSettingsLoadError'));
              if (seq !== seqRef.current) return null;
              busyRef.current = false;
              setState({ scopeKey, loading: false, saving: false, payload, error: '', stale: false });
              return payload;
            } catch (reason) {
              if (seq !== seqRef.current) return null;
              busyRef.current = false;
              setState({ scopeKey, loading: false, saving: false, payload: null, error: (reason && reason.message) || t('modelSettingsLoadError'), stale: false });
              return null;
            }
          }, [enabled, project, projectPath, scopeKey]);

          useEffect(() => {
            load({ keepOnce: true });
            return () => { seqRef.current += 1; busyRef.current = false; };
          }, [load]);

          const request = useCallback(async (body) => {
            if (!enabled) return false;
            const seq = ++seqRef.current;
            const scopeNow = scopeRef.current;
            const full = { ...body };
            if (scopeNow.project) full.project = scopeNow.project;
            if (scopeNow.projectPath) full.projectPath = scopeNow.projectPath;
            busyRef.current = true;
            setState(previous => ({ ...previous, scopeKey: scopeNow.scopeKey, saving: true, error: '', stale: false }));
            try {
              const response = await fetch(MODEL_SETTINGS_API, {
                method: 'POST',
                headers: { 'content-type': 'application/json', accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify(full),
              });
              let payload = null;
              try { payload = await response.json(); } catch {}
              if (!response.ok) {
                const message = payload && typeof payload.message === 'string' && payload.message ? payload.message : t('modelSettingsSaveError');
                throw new Error(message);
              }
              if (!payload || typeof payload !== 'object' || !payload.effective) throw new Error(t('modelSettingsSaveError'));
              if (seq !== seqRef.current) return false;
              busyRef.current = false;
              setState({ scopeKey: scopeNow.scopeKey, loading: false, saving: false, payload, error: '', stale: false });
              setRunOnce(null);
              return true;
            } catch (reason) {
              if (seq === seqRef.current) {
                busyRef.current = false;
                setState(previous => ({
                  ...previous,
                  scopeKey: scopeNow.scopeKey,
                  loading: false,
                  saving: false,
                  stale: true,
                  error: (reason && reason.message) || t('modelSettingsSaveError'),
                }));
              }
              return false;
            }
          }, [enabled, setRunOnce]);

          const saveSelection = useCallback(selection => request({
            action: 'save',
            selection: { mode: 'once', ...selection },
          }), [request]);
          const clearPreference = useCallback(() => request({ action: 'clear' }), [request]);
          const recheck = useCallback(() => load({ keepOnce: true }), [load]);
          const reload = recheck;
          const isBusy = useCallback(() => busyRef.current, []);
          const scopeMatches = state.scopeKey === scopeKey;
          const payload = enabled && scopeMatches ? state.payload : null;
          const error = enabled && scopeMatches ? state.error : '';
          const saving = enabled && scopeMatches ? state.saving : false;
          const stale = enabled && scopeMatches ? Boolean(state.stale) : false;
          const loading = enabled && (state.loading || !scopeMatches);
          const effective = modelEffectiveFor(payload, runOnce);
          const selection = modelSelectionFor(payload, runOnce);
          const ready = !enabled || (
            !loading
            && !saving
            && !stale
            && Boolean(payload)
            && Boolean(effective)
            && effective.status === 'ready'
          );
          return {
            loading,
            saving,
            payload,
            error,
            stale,
            effective,
            selection,
            ready,
            runOnce,
            setRunOnce,
            reload,
            recheck,
            isBusy,
            saveSelection,
            clearPreference,
          };
        }

        function ModelSettingsPanel({ settings, disabled = false, scopeKind = 'fragments' }) {
          const { loading, saving, payload, error, stale, reload, saveSelection, clearPreference, runOnce, setRunOnce, effective } = settings;
          const [expanded, setExpanded] = useState(false);
          const [draftMode, setDraftMode] = useState(null);
          const [pendingSelection, setPendingSelection] = useState(null);
          const bodyId = useUniqueId('cm-model-body');
          const catalog = payload && payload.catalog && typeof payload.catalog === 'object'
            ? payload.catalog
            : { available: false, providers: [], failures: [] };
          const providers = Array.isArray(catalog.providers) ? catalog.providers : [];
          const preference = payload && payload.preference ? payload.preference : null;
          const invalidPreference = Boolean(payload && payload.preferenceError);
          const mode = draftMode === 'once' && !runOnce
            ? (preference ? 'custom' : (invalidPreference ? 'invalid' : 'inherit'))
            : (draftMode || (runOnce ? 'once' : (preference ? 'custom' : (invalidPreference ? 'invalid' : 'inherit'))));
          const selection = mode === 'once' ? runOnce : mode === 'custom' ? (preference || pendingSelection) : null;
          const controlsDisabled = disabled || saving || loading || stale || !payload || Boolean(pendingSelection);
          const currentProviderId = selection ? selection.provider : '';
          const providerEntry = providers.find(item => item.id === currentProviderId) || null;
          const providerOptions = providers.map(item => ({
            id: item.id,
            name: item.name || item.id,
            unavailable: !Array.isArray(item.models) || item.models.length === 0,
          }));
          if (currentProviderId && !providerEntry) {
            const name = effective && effective.provider === currentProviderId && effective.providerName ? effective.providerName : currentProviderId;
            providerOptions.push({ id: currentProviderId, name, unavailable: true });
          }
          const providerModels = providerEntry && Array.isArray(providerEntry.models) ? providerEntry.models : [];
          const currentModelId = selection ? selection.model : '';
          const modelEntry = providerModels.find(item => item.id === currentModelId) || null;
          const modelOptions = providerModels.map(item => ({ id: item.id, name: item.name || item.id, unavailable: false }));
          if (currentModelId && !modelEntry) {
            const name = effective && effective.model === currentModelId && effective.modelName ? effective.modelName : currentModelId;
            modelOptions.push({ id: currentModelId, name, unavailable: true });
          }
          const efforts = modelEntry && modelEntry.reasoning && Array.isArray(modelEntry.reasoning.efforts) ? modelEntry.reasoning.efforts : [];
          const effortSupported = Boolean(modelEntry && modelEntry.reasoning && efforts.length > 0);
          const currentEffort = selection && selection.reasoningEffort ? selection.reasoningEffort : '';
          const effortOptions = efforts.map(item => ({ id: item.id, name: item.name || item.id, unavailable: false }));
          if (currentEffort && !efforts.some(item => item.id === currentEffort)) {
            const name = effective && effective.reasoningEffort === currentEffort && effective.reasoningEffortName ? effective.reasoningEffortName : currentEffort;
            effortOptions.push({ id: currentEffort, name, unavailable: true });
          }

          const pickInitialSelection = () => {
            const dshSelection = payload && payload.dsh && payload.dsh.selection ? payload.dsh.selection : null;
            let provider = dshSelection
              ? providers.find(item => item.id === dshSelection.provider && Array.isArray(item.models) && item.models.some(model => model.id === dshSelection.model))
              : null;
            if (!provider) provider = providers.find(item => Array.isArray(item.models) && item.models.length > 0);
            if (!provider) return null;
            let model = dshSelection && provider.id === dshSelection.provider
              ? provider.models.find(item => item.id === dshSelection.model)
              : null;
            if (!model) model = provider.models[0];
            if (!model) return null;
            const modelEfforts = model.reasoning && Array.isArray(model.reasoning.efforts) ? model.reasoning.efforts : [];
            const effort = dshSelection && dshSelection.reasoningEffort && modelEfforts.some(item => item.id === dshSelection.reasoningEffort)
              ? dshSelection.reasoningEffort
              : '';
            const selection = { provider: provider.id, model: model.id };
            if (effort) selection.reasoningEffort = effort;
            return selection;
          };

          useEffect(() => {
            setDraftMode(null);
            setPendingSelection(null);
          }, [payload]);

          useEffect(() => {
            if (draftMode === 'once' && !runOnce) setDraftMode(null);
          }, [draftMode, runOnce]);

          const selectionFrom = (providerId, modelId, effort) => {
            const next = { provider: providerId, model: modelId };
            if (effort) next.reasoningEffort = effort;
            return next;
          };

          const persistSelection = async (next) => {
            setPendingSelection(next);
            const saved = await saveSelection(next);
            if (!saved) setPendingSelection(null);
          };

          const onModeChange = async (event) => {
            const next = event.target.value;
            if (next === mode) return;
            if (next === 'once') {
              const initial = (mode === 'custom' && pendingSelection)
                || (preference ? selectionFrom(preference.provider, preference.model, preference.reasoningEffort) : null)
                || (mode === 'once' && runOnce)
                || pickInitialSelection();
              if (!initial) return;
              setDraftMode('once');
              setRunOnce(initial);
              return;
            }
            setRunOnce(null);
            if (next === 'inherit') {
              setDraftMode('inherit');
              setPendingSelection(null);
              if (preference || invalidPreference) await clearPreference();
              setDraftMode(null);
              return;
            }
            const initial = (mode === 'once' && runOnce)
              || (mode === 'custom' && pendingSelection)
              || (preference ? selectionFrom(preference.provider, preference.model, preference.reasoningEffort) : null)
              || pickInitialSelection();
            if (!initial) return;
            setDraftMode('custom');
            await persistSelection(initial);
          };
          const onProviderChange = async (event) => {
            const provider = providers.find(item => item.id === event.target.value);
            const model = provider && Array.isArray(provider.models) ? provider.models[0] : null;
            if (!provider || !model) return;
            const next = selectionFrom(provider.id, model.id, '');
            if (mode === 'once') {
              setRunOnce(next);
              return;
            }
            await persistSelection(next);
          };
          const onModelChange = async (event) => {
            if (!currentProviderId || !event.target.value) return;
            const next = selectionFrom(currentProviderId, event.target.value, '');
            if (mode === 'once') {
              setRunOnce(next);
              return;
            }
            await persistSelection(next);
          };
          const onEffortChange = async (event) => {
            if (!currentProviderId || !currentModelId) return;
            const next = selectionFrom(currentProviderId, currentModelId, event.target.value);
            if (mode === 'once') {
              setRunOnce(next);
              return;
            }
            await persistSelection(next);
          };

          const renderSelect = (labelKey, value, onChange, options, selectDisabled, placeholderKey) => h('label', { key: labelKey, className: 'cm-model-field' },
            h('span', { className: 'cm-audit-label' }, t(labelKey)),
            h('select', { className: 'cm-select cm-model-select', value, disabled: selectDisabled, onChange },
              placeholderKey ? h('option', { value: '' }, t(placeholderKey)) : null,
              options.map(option => h('option', { key: option.id, value: option.id, disabled: option.unavailable },
                option.unavailable ? `${option.name} (${t('modelOptionUnavailable')})` : option.name))
            )
          );

          const controls = [h('label', { key: 'source', className: 'cm-model-field' },
            h('span', { className: 'cm-audit-label' }, t('modelSettingsSource')),
            h('select', { className: 'cm-select cm-model-select', value: mode, disabled: controlsDisabled, onChange: onModeChange },
              invalidPreference ? h('option', { value: 'invalid', disabled: true }, t('modelSourceInvalid')) : null,
              h('option', { value: 'inherit' }, t('modelSourceInherit')),
              h('option', { value: 'custom', disabled: !catalog.available || providers.length === 0 }, t(scopeKind === 'project' ? 'modelSourceCustomProject' : 'modelSourceCustom')),
              h('option', { value: 'once', disabled: !catalog.available || providers.length === 0 }, t(scopeKind === 'project' ? 'modelSourceOnceProject' : 'modelSourceOnce'))
            )
          )];
          if (mode === 'custom' || mode === 'once') {
            controls.push(renderSelect('modelProvider', currentProviderId, onProviderChange, providerOptions, controlsDisabled || !providerOptions.length));
            controls.push(renderSelect('modelModel', currentModelId, onModelChange, modelOptions, controlsDisabled || !modelOptions.length));
            if (effortSupported) {
              controls.push(renderSelect('modelEffort', currentEffort, onEffortChange, effortOptions, controlsDisabled, 'modelEffortDefault'));
            } else {
              controls.push(h('label', { key: 'effort', className: 'cm-model-field' },
                h('span', { className: 'cm-audit-label' }, t('modelEffort')),
                h('div', { className: 'cm-model-static' }, modelEntry ? t('modelEffortUnsupported') : t('modelEffortUnknown'))
              ));
            }
          }

          const effectiveBlock = effective ? (effective.status === 'ready'
            ? h('p', { className: 'cm-model-effective', role: 'status' },
              h('strong', null, `${t('modelEffective')}: `),
              modelEffectiveLine(effective, scopeKind === 'project' ? t('modelOnceTagProject') : t('modelOnceTag'))
            )
            : h('p', { className: 'cm-model-effective is-warning', role: 'alert' },
              h('strong', null, `${t('modelEffective')}: `),
              modelIssueText(effective.issue)
            )) : null;

          return h('section', { className: cx('cm-model-settings', !expanded && 'is-collapsed'), 'aria-label': t('modelSettingsTitle') },
            h('div', { className: 'cm-model-head' },
              h('div', { className: 'cm-model-heading' },
                h('span', { className: 'cm-audit-label' }, t('modelSettingsTitle')),
                loading ? h('span', { className: 'cm-model-status', role: 'status' }, t('modelLoading')) : null,
                saving ? h('span', { className: 'cm-model-status', role: 'status' }, t('modelSaving')) : null
              ),
              h('div', { className: 'cm-model-head-actions' },
                h('button', {
                  type: 'button',
                  className: 'cm-mini-btn cm-model-toggle',
                  'aria-expanded': expanded,
                  'aria-controls': bodyId,
                  title: expanded ? t('modelSettingsCollapse') : t('modelSettingsExpand'),
                  onClick: () => setExpanded(value => !value),
                },
                  h('span', null, expanded ? t('modelSettingsCollapse') : t('modelSettingsExpand')),
                  h('span', { 'aria-hidden': 'true' }, expanded ? '▴' : '▾')
                ),
                h('button', { type: 'button', className: 'cm-mini-btn', disabled: controlsDisabled, onClick: reload, title: t('modelRefresh'), 'aria-label': t('modelRefresh') },
                  h(Icon, { name: 'refresh', size: 12 })
                )
              )
            ),
            error ? h('div', { className: 'cm-audit-warning', role: 'alert' },
              h('span', null, error),
              h('button', { type: 'button', className: 'cm-mini-btn', disabled: loading || saving, onClick: reload }, t('retry'))
            ) : null,
            !payload ? (!loading && !error ? h('p', { className: 'cm-audit-sub' }, t('modelSettingsLoadError')) : null)
              : h('div', { id: bodyId, className: 'cm-model-body' },
                !expanded
                  ? (effective ? (effective.status === 'ready'
                    ? h('p', { className: 'cm-model-compact', role: 'status' },
                      h('strong', null, `${t('modelEffective')}: `),
                      modelEffectiveLine(effective, scopeKind === 'project' ? t('modelOnceTagProject') : t('modelOnceTag'))
                    )
                    : h('p', { className: 'cm-model-compact is-warning', role: 'alert' },
                      h('strong', null, `${t('modelEffective')}: `),
                      modelIssueText(effective.issue)
                    )) : null)
                  : h(React.Fragment, null,
                    h('div', { className: 'cm-model-controls' }, controls),
                    invalidPreference ? h('div', { className: 'cm-audit-warning', role: 'alert' },
                      h('span', null, t('modelPreferenceInvalid')),
                      h('button', {
                        type: 'button',
                        className: 'cm-mini-btn',
                        disabled: controlsDisabled,
                        onClick: async () => { await clearPreference(); },
                      }, t('modelResetPreference'))
                    ) : null,
                    effectiveBlock,
                    catalog.available === false && effective && effective.issue !== 'catalog-unavailable'
                      ? h('p', { className: 'cm-audit-sub' }, t('modelCatalogUnavailable'))
                      : null,
                    !preference && catalog.available && providers.length === 0
                      ? h('p', { className: 'cm-audit-sub' }, t('modelCatalogEmpty'))
                      : null,
                    Array.isArray(catalog.failures) && catalog.failures.length
                      ? h('p', { className: 'cm-audit-sub' }, fill(t('modelCatalogFailures'), {
                        providers: catalog.failures.map(item => item.name || item.id).join(', '),
                      }))
                      : null,
                    mode === 'invalid' ? null
                      : h('p', { className: 'cm-audit-sub' }, t(mode === 'once' ? 'modelOnceHint' : 'modelSettingsSavedHint'))
                  )
              )
          );
        }

        const EMPTY_WORKSPACES = [];
        function noWorkspaces() { return EMPTY_WORKSPACES; }

        function selectWorkspaceItems(snapshot) {
          return snapshot && Array.isArray(snapshot.items) ? snapshot.items : EMPTY_WORKSPACES;
        }

        function auditPathKey(value) {
          return String(value || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
        }

        function auditFolderTitle(value) {
          const parts = String(value || '').split(/[\\/]+/).filter(Boolean);
          return parts.length ? parts[parts.length - 1] : 'Project';
        }

        function isAbsoluteFolderInput(value) {
          const text = String(value || '');
          return /^[a-zA-Z]:[\\/]/.test(text) || text.startsWith('\\\\') || text.startsWith('/');
        }

        function buildProjectOptions(serverProjects, workspaceItems, extraProjects) {
          const out = [];
          const seenPaths = new Set();
          const seenNames = new Set();
          const add = (key, name, description, source, exists, path) => {
            const cleanPath = typeof path === 'string' && path.trim() ? path.trim() : '';
            if (cleanPath) {
              const pk = auditPathKey(cleanPath);
              if (seenPaths.has(pk)) return;
              seenPaths.add(pk);
            } else {
              const nk = String(name || '').trim().toLowerCase();
              if (seenNames.has(nk)) return;
              seenNames.add(nk);
            }
            out.push({
              key,
              name: String(name || 'Project'),
              description: description || '',
              source,
              exists: Boolean(exists),
              path: cleanPath || null,
            });
          };
          (Array.isArray(serverProjects) ? serverProjects : []).forEach((item) => {
            if (!item || !item.name) return;
            add(`book:${item.name}`, item.name, item.description || '', 'book', item.exists, item.path || '');
          });
          (Array.isArray(workspaceItems) ? workspaceItems : []).forEach((item) => {
            if (!item || typeof item.path !== 'string' || !item.path) return;
            add(`ws:${item.path}`, item.title || auditFolderTitle(item.path), item.path, 'workspace', true, item.path);
          });
          (Array.isArray(extraProjects) ? extraProjects : []).forEach((item) => {
            if (!item || typeof item.path !== 'string' || !item.path) return;
            add(`path:${item.path}`, item.name || auditFolderTitle(item.path), item.path, 'path', true, item.path);
          });
          return out;
        }

        function executorText(value) {
          const key = String(value || 'unknown').toLowerCase();
          const known = { deepseek: true, codex: true, claude: true, gemini: true, other: true, unknown: true };
          if (known[key]) return t(`auditExecutor${key[0].toUpperCase()}${key.slice(1)}`);
          return String(value);
        }

        function channelText(value) {
          const key = String(value || 'unknown').toLowerCase();
          const known = { plugin: true, dsh_chat: true, external: true, unknown: true };
          if (!known[key]) return String(value || '');
          const camel = key === 'dsh_chat' ? 'DshChat' : `${key[0].toUpperCase()}${key.slice(1)}`;
          return t(`auditChannel${camel}`);
        }

        function ratingSourceText(source) {
          const key = String(source || '').toLowerCase();
          const known = { human: true, external_ai: true, user_entered: true, self: true, unknown: true };
          if (!known[key]) return '';
          const camel = key === 'external_ai' ? 'ExternalAi' : key === 'user_entered' ? 'UserEntered' : `${key[0].toUpperCase()}${key.slice(1)}`;
          return t(`ratingSource${camel}`);
        }

        function authorshipText(source) {
          const key = String(source || '').toLowerCase();
          if (key === 'runtime') return t('auditAuthorshipRuntime');
          if (key === 'manual') return t('auditAuthorshipManual');
          return key === 'unknown' ? t('auditAuthorshipUnknown') : '';
        }

        function AuditRating({
          reportPath, initialMentor, initialRatingSource, initialReviewer, initialSelfScore,
          onRated, showToast, version, onVersionConflict,
        }) {
          const hasMentor = initialMentor !== null && initialMentor !== undefined;
          const existingSource = ['human', 'external_ai', 'user_entered', 'unknown'].includes(initialRatingSource)
            ? initialRatingSource
            : '';
          const initialChoice = existingSource === 'human' ? 'human'
            : existingSource === 'external_ai' ? 'external_ai'
              : existingSource === 'user_entered' ? 'legacy'
                : existingSource === 'unknown' ? 'unknown' : 'human';
          const [value, setValue] = useState(hasMentor ? String(initialMentor) : '');
          const [source, setSource] = useState(initialChoice);
          const [reviewer, setReviewer] = useState(typeof initialReviewer === 'string' ? initialReviewer : '');
          const [saving, setSaving] = useState(false);
          const [error, setError] = useState('');
          const [errorField, setErrorField] = useState('');
          const saveGuardRef = useRef(false);
          const fieldBaseId = useUniqueId('rating-field');
          const hintId = `${fieldBaseId}-hint`;
          const valueErrorId = `${fieldBaseId}-error`;
          const reviewerErrorId = `${fieldBaseId}-reviewer-error`;
          useEffect(() => {
            setValue(hasMentor ? String(initialMentor) : '');
            setSource(initialChoice);
            setReviewer(typeof initialReviewer === 'string' ? initialReviewer : '');
            setError('');
            setErrorField('');
          }, [reportPath, initialMentor, initialRatingSource, initialReviewer]);
          const save = async () => {
            if (saveGuardRef.current) return;
            const raw = String(value).trim().replace(',', '.');
            const score = Number(raw);
            if (!/^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$/.test(raw) || !Number.isFinite(score) || score < 0 || score > 10) {
              setError(t('auditRateInvalid'));
              setErrorField('value');
              return;
            }
            const knownVersion = typeof version === 'string' ? version : '';
            if (!knownVersion) {
              // Rating is only allowed for the exact document revision the user saw.
              if (onVersionConflict) onVersionConflict({}, 'version-required', reportPath);
              setError(t('auditVersionChanged'));
              setErrorField('general');
              return;
            }
            const reviewerValue = String(reviewer || '').trim();
            if (source === 'external_ai' && reviewerValue.length > 80) {
              setError(t('auditRateReviewerInvalid'));
              setErrorField('reviewer');
              return;
            }
            const ratingSource = source === 'human' ? 'human'
              : source === 'external_ai' ? 'external_ai'
                : source === 'legacy' ? 'user_entered' : source;
            const body = { reportPath, mentor: score, version: knownVersion, ratingSource };
            if (source === 'external_ai' && reviewerValue) body.reviewer = reviewerValue;
            saveGuardRef.current = true;
            setSaving(true);
            setError('');
            setErrorField('');
            try {
              const response = await fetch(AUDIT_RATE_API, {
                method: 'POST',
                headers: { 'content-type': 'application/json', accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify(body),
              });
              const payload = await response.json().catch(() => null);
              if (!response.ok) {
                const code = payload && typeof payload.error === 'string' ? payload.error : '';
                if (response.status === 409) {
                  if (onVersionConflict) onVersionConflict(payload || {}, code, reportPath);
                  throw new Error(code === 'version-conflict'
                    ? t('auditVersionChanged')
                    : (payload && payload.message) || t('auditVersionChanged'));
                }
                if (response.status === 503) {
                  throw new Error((payload && payload.message) || t('auditStorageBusy'));
                }
                throw new Error(payload && payload.message ? payload.message : t('auditRateError'));
              }
              if (payload && payload.dashboard && payload.dashboard.ok === false) {
                showToast(fill(t('auditDashboardWarning'), { message: payload.dashboard.message || payload.dashboard.error || '' }));
              } else {
                showToast(t('auditRateSaved'));
              }
              if (onRated) onRated(payload || {});
            } catch (reason) {
              setError((reason && reason.message) || t('auditRateError'));
              setErrorField('general');
            } finally {
              saveGuardRef.current = false;
              setSaving(false);
            }
          };
          return h('div', { className: 'cm-audit-rate' },
            h('div', { className: 'cm-audit-rate-head' },
              h('span', { className: 'cm-audit-label' }, t('auditRateLabel')),
              h('span', { className: 'cm-audit-sub' },
                hasMentor ? `${formatScore(initialMentor)}/10` : t('auditHistoryNoScore'))
            ),
            h('div', { className: 'cm-audit-rate-row' },
              h('input', {
                type: 'text',
                inputMode: 'decimal',
                className: 'cm-input cm-audit-rate-input',
                value,
                disabled: saving,
                placeholder: t('auditRatePlaceholder'),
                'aria-label': t('auditRateLabel'),
                'aria-invalid': error && errorField === 'value' ? 'true' : 'false',
                'aria-describedby': error && (errorField === 'value' || errorField === 'general') ? `${hintId} ${valueErrorId}` : hintId,
                onChange: event => {
                  setValue(event.target.value);
                  if (error) { setError(''); setErrorField(''); }
                },
                onKeyDown: event => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    save();
                  }
                },
              }),
              h('button', {
                type: 'button',
                className: 'cm-btn cm-btn-primary',
                disabled: saving,
                'aria-busy': saving ? 'true' : 'false',
                onClick: save,
              }, saving ? t('auditRateSaving') : t('auditRateSave'))
            ),
            h('label', { className: 'cm-audit-sub cm-audit-rate-source' },
              h('span', null, t('auditRateSourceLabel')),
              h('select', {
                className: 'cm-select',
                value: source,
                disabled: saving,
                'aria-label': t('auditRateSourceLabel'),
                onChange: event => setSource(event.target.value),
              },
                h('option', { value: 'human' }, t('auditRateSourceMine')),
                h('option', { value: 'external_ai' }, t('auditRateSourceExternal')),
                existingSource === 'user_entered' ? h('option', { value: 'legacy' }, t('auditRateSourceLegacy')) : null,
                existingSource === 'unknown' ? h('option', { value: 'unknown' }, t('auditRateSourceUnknown')) : null
              )
            ),
            source === 'external_ai'
              ? h('input', {
                  type: 'text',
                  className: 'cm-input cm-audit-rate-reviewer',
                  value: reviewer,
                  maxLength: 80,
                  disabled: saving,
                  placeholder: t('auditRateReviewerPlaceholder'),
                  'aria-label': t('auditRateReviewer'),
                  'aria-invalid': error && errorField === 'reviewer' ? 'true' : 'false',
                  'aria-describedby': error && errorField === 'reviewer' ? `${hintId} ${reviewerErrorId}` : hintId,
                  onChange: event => {
                    setReviewer(event.target.value);
                    if (error) { setError(''); setErrorField(''); }
                  },
                })
              : null,
            initialSelfScore !== null && initialSelfScore !== undefined
              ? h('p', { className: 'cm-audit-sub' },
                  fill(t('auditRateSelfKept'), { score: formatScore(initialSelfScore) }))
              : null,
            h('p', { className: 'cm-audit-sub', id: hintId }, t('auditRateHint')),
            error ? h('p', {
              id: errorField === 'reviewer' ? reviewerErrorId : valueErrorId,
              className: 'cm-note cm-audit-warn',
              role: 'alert',
            }, error) : null
          );
        }

        function ClarifyForm({ reportPath, current, onRated, showToast, version, onVersionConflict }) {
          const source = current && typeof current === 'object' ? current : {};
          const hasScore = Boolean(source.hasScore
            || (source.mentor !== null && source.mentor !== undefined));
          const curExecutor = source.executor || 'unknown';
          const curChannel = source.channel || 'unknown';
          const curProvider = source.provider || '';
          const curModel = source.model || '';
          const curSource = source.ratingSource || '';
          const curReviewer = source.reviewer || '';
          const knownSources = ['human', 'external_ai', 'user_entered', 'self', 'unknown'];
          const initialSource = knownSources.includes(curSource) ? curSource : '';
          const [open, setOpen] = useState(false);
          const [executor, setExecutor] = useState(curExecutor === 'unknown' ? '' : curExecutor);
          const [channel, setChannel] = useState(curChannel);
          const [provider, setProvider] = useState(curProvider);
          const [model, setModel] = useState(curModel);
          const [ratingSource, setRatingSource] = useState(initialSource);
          const [reviewer, setReviewer] = useState(curReviewer);
          const [saving, setSaving] = useState(false);
          const [error, setError] = useState('');
          const [errorField, setErrorField] = useState('');
          const saveGuardRef = useRef(false);
          const triggerRef = useRef(null);
          const formRef = useRef(null);
          const clarifyBaseId = useUniqueId('clarify');
          const formId = `${clarifyBaseId}-form`;
          const executorErrorId = `${clarifyBaseId}-executor-error`;
          const generalErrorId = `${clarifyBaseId}-error`;
          const resetFields = () => {
            setExecutor(curExecutor === 'unknown' ? '' : curExecutor);
            setChannel(curChannel);
            setProvider(curProvider);
            setModel(curModel);
            setRatingSource(initialSource);
            setReviewer(curReviewer);
            setError('');
            setErrorField('');
          };
          useEffect(() => {
            resetFields();
          }, [reportPath, curExecutor, curChannel, curProvider, curModel, curSource, curReviewer]);

          const executorLabel = value => (value && value !== 'unknown'
            ? executorText(value) : t('auditExecutorUnknown'));
          const channelLabel = value => (value && value !== 'unknown'
            ? channelText(value) : t('auditClarifyNone'));
          const plainLabel = value => (value ? String(value) : t('auditClarifyNone'));
          const sourceLabel = value => ratingSourceText(value) || t('auditClarifyNone');

          const executorRaw = executor.trim();
          const targetExecutor = executorRaw === '' ? 'unknown' : executorRaw;
          const executorValid = targetExecutor === 'unknown'
            || /^[\p{L}\p{N}][\p{L}\p{N}._-]{0,39}$/u.test(executorRaw);
          const targetChannel = channel || 'unknown';
          const targetProvider = provider.trim() || curProvider;
          const targetModel = model.trim() || curModel;
          const targetSource = ratingSource || curSource;
          const targetReviewer = targetSource === 'external_ai' ? (reviewer.trim() || curReviewer) : curReviewer;

          const changes = [];
          if (executorValid && targetExecutor !== curExecutor) {
            changes.push({
              key: 'executor',
              text: `${t('auditClarifyAuthor')}: ${executorLabel(curExecutor)} → ${executorLabel(targetExecutor)}`,
            });
          }
          if (targetChannel !== curChannel) {
            changes.push({
              key: 'channel',
              text: `${t('auditClarifyChannel')}: ${channelLabel(curChannel)} → ${channelLabel(targetChannel)}`,
            });
          }
          if (targetProvider !== curProvider) {
            changes.push({
              key: 'provider',
              text: `${t('auditClarifyProvider')}: ${plainLabel(curProvider)} → ${plainLabel(targetProvider)}`,
            });
          }
          if (targetModel !== curModel) {
            changes.push({
              key: 'model',
              text: `${t('auditClarifyModel')}: ${plainLabel(curModel)} → ${plainLabel(targetModel)}`,
            });
          }
          if (hasScore && targetSource && targetSource !== curSource) {
            changes.push({
              key: 'ratingSource',
              text: `${t('auditClarifySource')}: ${sourceLabel(curSource)} → ${sourceLabel(targetSource)}`,
            });
          }
          if (targetSource === 'external_ai' && targetReviewer !== curReviewer) {
            changes.push({
              key: 'reviewer',
              text: `${t('auditRateReviewer')}: ${plainLabel(curReviewer)} → ${plainLabel(targetReviewer)}`,
            });
          }

          const closeForm = () => {
            const active = typeof document !== 'undefined' ? document.activeElement : null;
            const focusInside = Boolean(active && formRef.current && typeof formRef.current.contains === 'function' && formRef.current.contains(active));
            setOpen(false);
            resetFields();
            if (focusInside && triggerRef.current && typeof triggerRef.current.focus === 'function') {
              const focusTrigger = () => {
                if (triggerRef.current && typeof triggerRef.current.focus === 'function') triggerRef.current.focus();
              };
              if (typeof requestAnimationFrame === 'function') requestAnimationFrame(focusTrigger);
              else setTimeout(focusTrigger, 0);
            }
          };
          const save = async () => {
            if (saveGuardRef.current) return;
            setError('');
            setErrorField('');
            if (!executorValid) {
              setError(t('auditClarifyAuthorInvalid'));
              setErrorField('executor');
              return;
            }
            if (changes.length === 0) {
              setError(t('auditClarifyNoChanges'));
              setErrorField('general');
              return;
            }
            const knownVersion = typeof version === 'string' ? version : '';
            if (!knownVersion) {
              if (onVersionConflict) onVersionConflict({}, 'version-required', reportPath);
              setError(t('auditVersionChanged'));
              setErrorField('general');
              return;
            }
            const body = { reportPath, version: knownVersion };
            changes.forEach(change => {
              if (change.key === 'executor') body.executor = targetExecutor;
              else if (change.key === 'channel') body.channel = targetChannel;
              else if (change.key === 'provider') body.provider = targetProvider;
              else if (change.key === 'model') body.model = targetModel;
              else if (change.key === 'ratingSource') body.ratingSource = targetSource;
              else if (change.key === 'reviewer') body.reviewer = targetReviewer;
            });
            saveGuardRef.current = true;
            setSaving(true);
            try {
              const response = await fetch(AUDIT_RATE_API, {
                method: 'POST',
                headers: { 'content-type': 'application/json', accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify(body),
              });
              const payload = await response.json().catch(() => null);
              if (!response.ok) {
                const code = payload && typeof payload.error === 'string' ? payload.error : '';
                if (code === 'self-score-conflict') {
                  throw new Error(t('auditClarifySelfConflict'));
                }
                if (response.status === 409) {
                  if (onVersionConflict) onVersionConflict(payload || {}, code, reportPath);
                  throw new Error(code === 'version-conflict'
                    ? t('auditVersionChanged')
                    : (payload && payload.message) || t('auditVersionChanged'));
                }
                if (response.status === 503) {
                  throw new Error((payload && payload.message) || t('auditStorageBusy'));
                }
                throw new Error(payload && payload.message ? payload.message : t('auditClarifyError'));
              }
              if (payload && payload.dashboard && payload.dashboard.ok === false) {
                showToast(fill(t('auditDashboardWarning'), { message: payload.dashboard.message || payload.dashboard.error || '' }));
              } else {
                showToast(t('auditClarifySaved'));
              }
              closeForm();
              if (onRated) onRated(payload || {});
            } catch (reason) {
              setError((reason && reason.message) || t('auditClarifyError'));
              setErrorField('general');
            } finally {
              saveGuardRef.current = false;
              setSaving(false);
            }
          };

          const channelOptions = ['unknown', 'plugin', 'dsh_chat', 'external'];
          if (!channelOptions.includes(targetChannel)) channelOptions.push(targetChannel);
          const sourceOptions = [''].concat(knownSources);
          if (curSource && !sourceOptions.includes(curSource)) sourceOptions.push(curSource);
          return h('div', { className: 'cm-clarify', id: formId },
            h('button', {
              type: 'button',
              ref: triggerRef,
              className: 'cm-btn',
              'aria-expanded': open,
              'aria-controls': formId,
              disabled: saving,
              onClick: () => (open ? closeForm() : (resetFields(), setOpen(true))),
            }, t('auditClarifyAction')),
            open
              ? h('form', {
                  ref: formRef,
                  className: 'cm-clarify-form',
                  'aria-describedby': error && errorField !== 'executor' ? generalErrorId : undefined,
                  onSubmit: event => {
                    event.preventDefault();
                    save();
                  },
                  onKeyDown: event => {
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      closeForm();
                    }
                  },
                },
                  h('div', { className: 'cm-clarify-form-head' },
                    h('span', { className: 'cm-clarify-title' }, t('auditClarifyTitle')),
                    h('p', { className: 'cm-audit-sub' }, t('auditClarifyHint'))
                  ),
                  h('div', { className: 'cm-clarify-fields' },
                    h('label', { className: 'cm-clarify-field' },
                      h('span', null, t('auditClarifyAuthor')),
                      h('input', {
                        type: 'text',
                        className: 'cm-input',
                        list: 'cm-clarify-executors',
                        maxLength: 40,
                        value: executor,
                        disabled: saving,
                        placeholder: t('auditClarifyAuthorPlaceholder'),
                        'aria-invalid': error && errorField === 'executor' ? 'true' : 'false',
                        'aria-describedby': error && errorField === 'executor' ? executorErrorId : undefined,
                        onChange: event => {
                          setExecutor(event.target.value);
                          if (error) { setError(''); setErrorField(''); }
                        },
                      }),
                      h('datalist', { id: 'cm-clarify-executors' },
                        ['deepseek', 'codex', 'claude', 'gemini', 'other'].map(value =>
                          h('option', { key: value, value })))
                    ),
                    h('label', { className: 'cm-clarify-field' },
                      h('span', null, t('auditClarifyChannel')),
                      h('select', {
                        className: 'cm-select',
                        value: targetChannel,
                        disabled: saving,
                        onChange: event => setChannel(event.target.value),
                      }, channelOptions.map(value =>
                        h('option', { key: value, value }, channelLabel(value))))
                    ),
                    h('label', { className: 'cm-clarify-field' },
                      h('span', null, t('auditClarifyProvider')),
                      h('input', {
                        type: 'text',
                        className: 'cm-input',
                        maxLength: 64,
                        value: provider,
                        disabled: saving,
                        onChange: event => setProvider(event.target.value),
                      })
                    ),
                    h('label', { className: 'cm-clarify-field' },
                      h('span', null, t('auditClarifyModel')),
                      h('input', {
                        type: 'text',
                        className: 'cm-input',
                        maxLength: 64,
                        value: model,
                        disabled: saving,
                        onChange: event => setModel(event.target.value),
                      })
                    ),
                    hasScore
                      ? h('label', { className: 'cm-clarify-field' },
                          h('span', null, t('auditClarifySource')),
                          h('select', {
                            className: 'cm-select',
                            value: ratingSource,
                            disabled: saving,
                            onChange: event => setRatingSource(event.target.value),
                          }, sourceOptions.map(value =>
                            h('option', { key: value || 'empty', value },
                              value ? sourceLabel(value) : t('auditClarifyNone'))))
                        )
                      : h('p', { className: 'cm-audit-sub' }, t('auditClarifyNoScoreSource')),
                    targetSource === 'external_ai'
                      ? h('label', { className: 'cm-clarify-field' },
                          h('span', null, t('auditRateReviewer')),
                          h('input', {
                            type: 'text',
                            className: 'cm-input',
                            maxLength: 80,
                            value: reviewer,
                            disabled: saving,
                            placeholder: t('auditRateReviewerPlaceholder'),
                            onChange: event => setReviewer(event.target.value),
                          })
                        )
                      : null
                  ),
                  changes.length > 0
                    ? h('div', { className: 'cm-clarify-changes', role: 'status' },
                        h('strong', null, t('auditClarifyChanges')),
                        h('ul', { className: 'cm-clarify-change-list' },
                          changes.map(change => h('li', { key: change.key }, change.text)))
                      )
                    : h('p', { className: 'cm-audit-sub' }, t('auditClarifyNoChanges')),
                  error
                    ? h('p', {
                        id: errorField === 'executor' ? executorErrorId : generalErrorId,
                        className: 'cm-note cm-audit-warn',
                        role: 'alert',
                      }, error)
                    : null,
                  h('div', { className: 'cm-clarify-actions' },
                    h('button', {
                      type: 'submit',
                      className: 'cm-btn cm-btn-primary',
                      disabled: saving || changes.length === 0,
                      'aria-busy': saving ? 'true' : 'false',
                    }, saving ? t('auditClarifySaving') : t('auditClarifySave')),
                    h('button', {
                      type: 'button',
                      className: 'cm-btn',
                      disabled: saving,
                      onClick: closeForm,
                    }, t('auditClarifyCancel'))
                  )
                )
              : null
          );
        }

        function Workbench({ openChat, chatAvailable, onBusyChange, workspaceItems }) {
          const [code, setCode] = useStoredValue(wbStore, 'wb.code', '');
          const [language, setLanguage] = useStoredValue(wbStore, 'wb.language', 'Python');
          const [result, setResult] = useStoredValue(wbStore, 'wb.result', null);
          const [toast, setToast] = useState('');
          const [mode, setMode] = useStoredValue(wbStore, 'wb.mode', 'code');
          const [auditRun] = useStoredValue(auditStore, 'audit.run', null);
          const auditBusy = Boolean(auditRun && auditRun.status === 'running');
          const gutterRef = useRef(null);
          const codeRef = useRef(null);
          const fileRef = useRef(null);
          const modeTabId = useUniqueId('mode-tab');
          const modePanelId = useUniqueId('mode-panel');
          const activateModeTab = (index) => setMode(index === 0 ? 'code' : 'project');
          const { showToast, pauseToast, resumeToast, dismissToast } = useToastController(toast, setToast, 5000);
          const modelSettings = useModelSettings({ scope: 'fragments' });

          const streaming = Boolean(result && result.status === 'streaming');
          const busyNow = streaming || auditBusy;
          const modelReady = modelSettings.ready;
          const wasStreamingRef = useRef(false);

          useEffect(() => {
            if (onBusyChange) onBusyChange(busyNow);
          }, [busyNow, onBusyChange]);

          useEffect(() => {
            if (streaming) {
              wasStreamingRef.current = true;
            } else if (wasStreamingRef.current) {
              wasStreamingRef.current = false;
              modelSettings.setRunOnce(null);
            }
          }, [streaming, modelSettings.setRunOnce]);

          useEffect(() => () => {
            if (onBusyChange) onBusyChange(false);
          }, [onBusyChange]);

          const stopStream = () => {
            if (wbRuntime.stream) wbRuntime.stream.abort();
          };

          const closeResult = () => {
            const controller = wbRuntime.stream;
            wbRuntime.stream = null;
            if (controller) {
              try { controller.abort(); } catch {}
            }
            setResult(null);
          };

          const askAi = useCallback(async (action) => {
            const source = code;
            if (!source.trim()) {
              showToast(t('emptyCodeError'));
              return;
            }
            if (!modelReady) {
              showToast(t('modelNotReady'));
              return;
            }
            if (modelSettings.isBusy()) {
              showToast(t('modelNotReady'));
              return;
            }
            const selection = modelSettings.selection;
            const launchModel = modelSettings.effective && modelSettings.effective.status === 'ready' ? modelSettings.effective : null;
            // Re-read the live selection right before launch. If DSH defaults or
            // this scope's saved preference changed (possibly in another tab),
            // neither the snippet nor the stale selection reaches the model.
            const freshPayload = await modelSettings.recheck();
            const freshEffective = modelEffectiveFor(freshPayload, modelSettings.runOnce);
            const freshSelection = modelSelectionFor(freshPayload, modelSettings.runOnce);
            if (!freshPayload || !freshEffective || freshEffective.status !== 'ready'
              || modelSelectionSignature(freshSelection) !== modelSelectionSignature(selection)
              || !sameModelEffective(launchModel, freshEffective)) {
              showToast(t('modelSelectionChanged'));
              return;
            }
            if (wbRuntime.stream) {
              try { wbRuntime.stream.abort(); } catch {}
              wbRuntime.stream = null;
            }
            const controller = new AbortController();
            wbRuntime.stream = controller;
            setResult({
              status: 'streaming',
              action,
              source,
              raw: '',
              error: '',
              stopped: false,
              fixed: null,
              explanation: '',
              hunks: [],
              decisions: {},
              applied: false,
              appliedCode: '',
              ambiguous: false,
              empty: false,
              model: launchModel,
            });
            try {
              const response = await fetch(AI_API, {
                method: 'POST',
                headers: { 'content-type': 'application/json', accept: 'text/event-stream', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ code: source, language, action, modelSelection: selection }),
                signal: controller.signal,
              });
              if (!response.ok) {
                let message = '';
                let errorCode = '';
                try {
                  const payload = await response.json();
                  if (payload && typeof payload.message === 'string') message = payload.message;
                  if (payload && typeof payload.error === 'string') errorCode = payload.error;
                } catch {}
                if (errorCode === 'model-selection-changed' || errorCode === 'selection-preference-missing'
                  || errorCode === 'model-unavailable' || errorCode === 'model-settings-unavailable') {
                  modelSettings.reload();
                }
                if (errorCode === 'model-selection-changed' && !message) message = t('modelSelectionChanged');
                if (!message) message = (response.status === 401 || response.status === 403) ? t('aiAuthError') : t('aiErrorDefault');
                throw new Error(message);
              }
              const finish = (raw) => {
                if (wbRuntime.stream !== controller) return;
                if (!raw.trim()) {
                  setResult(prev => (prev && prev.status === 'streaming' ? { ...prev, status: 'error', error: t('aiErrorDefault') } : prev));
                  return;
                }
                const parsed = parseAiText(raw, action);
                const hunks = parsed.fixed !== null && parsed.fixed !== source ? computeHunks(source, parsed.fixed) : [];
                const decisions = {};
                hunks.forEach(hunk => { decisions[hunk.id] = 'accept'; });
                setResult(prev => (prev && prev.status === 'streaming' ? {
                  ...prev,
                  status: 'done',
                  raw,
                  fixed: parsed.fixed,
                  explanation: parsed.explanation,
                  hunks,
                  decisions,
                  ambiguous: Boolean(parsed.ambiguous),
                  empty: Boolean(parsed.empty),
                } : prev));
              };
              if (!response.body || typeof response.body.getReader !== 'function') {
                setResult(prev => (prev && prev.status === 'streaming' ? { ...prev, status: 'error', error: t('aiIncomplete') } : prev));
                return;
              }
              const reader = response.body.getReader();
              const decoder = new TextDecoder();
              let buffer = '';
              let raw = '';
              let finished = false;
              let sawDone = false;
              let streamError = '';
              while (!finished) {
                const chunk = await reader.read();
                if (chunk.done) break;
                buffer += decoder.decode(chunk.value, { stream: true });
                let boundary = buffer.indexOf('\n\n');
                while (boundary >= 0) {
                  const block = buffer.slice(0, boundary);
                  buffer = buffer.slice(boundary + 2);
                  const dataLine = block.split(/\r?\n/).find(line => line.startsWith('data:'));
                  if (dataLine) {
                    let event;
                    try { event = JSON.parse(dataLine.slice(5).trim()); } catch { event = null; }
                    if (event && event.type === 'start' && event.model) {
                      if (wbRuntime.stream !== controller) return;
                      setResult(prev => (prev && prev.status === 'streaming' ? { ...prev, model: event.model } : prev));
                    } else if (event && event.type === 'delta' && typeof event.text === 'string') {
                      raw += event.text;
                      if (wbRuntime.stream !== controller) return;
                      setResult(prev => (prev && prev.status === 'streaming' ? { ...prev, raw } : prev));
                    } else if (event && event.type === 'error') {
                      streamError = typeof event.message === 'string' && event.message ? event.message : t('aiErrorDefault');
                      finished = true;
                    } else if (event && event.type === 'done') {
                      sawDone = true;
                      finished = true;
                    }
                  }
                  boundary = buffer.indexOf('\n\n');
                }
              }
              if (wbRuntime.stream !== controller) return;
              if (streamError) {
                setResult(prev => (prev && prev.status === 'streaming' ? { ...prev, status: 'error', raw, error: streamError } : prev));
                return;
              }
              if (!sawDone) {
                setResult(prev => (prev && prev.status === 'streaming' ? { ...prev, status: 'error', raw, error: t('aiIncomplete') } : prev));
                return;
              }
              finish(raw);
            } catch (reason) {
              if (wbRuntime.stream !== controller) return;
              const aborted = controller.signal.aborted;
              setResult(prev => {
                if (!prev || prev.status !== 'streaming') return prev;
                return {
                  ...prev,
                  status: 'error',
                  stopped: aborted,
                  error: aborted ? t('stopped') : ((reason && reason.message) || t('aiErrorDefault')),
                };
              });
            } finally {
              if (wbRuntime.stream === controller) wbRuntime.stream = null;
              modelSettings.setRunOnce(null);
            }
          }, [code, language, modelSettings.selection, modelSettings.effective, modelSettings.ready, modelSettings.runOnce, modelSettings.recheck, modelSettings.reload, modelSettings.isBusy, modelSettings.setRunOnce]);

          const copyText = async (text, okMessage) => {
            try {
              await navigator.clipboard.writeText(text);
              showToast(okMessage);
            } catch {
              showToast(t('copyFailedShort'));
            }
          };

          const resetResult = () => {
            const controller = wbRuntime.stream;
            wbRuntime.stream = null;
            if (controller) {
              try { controller.abort(); } catch {}
            }
            setResult(null);
          };

          const loadSample = () => {
            resetResult();
            setLanguage('Python');
            setCode(SAMPLE_CODE);
          };

          const clearAll = () => {
            resetResult();
            setCode('');
          };

          const onFileChange = async (event) => {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            try {
              if (file.size > 400000) {
                showToast(t('tooLargeFile'));
                return;
              }
              const text = await file.text();
              if (text.length > 80000) {
                showToast(t('tooLargeFile'));
                return;
              }
              resetResult();
              setCode(text);
              setLanguage(detectLanguage(file.name));
            } catch {
              showToast(t('fileReadError'));
            } finally {
              event.target.value = '';
            }
          };

          const onCodeKeyDown = (event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
              event.preventDefault();
              if (code.trim() && !streaming) askAi('fix');
              return;
            }
            if (event.key === 'Tab') {
              event.preventDefault();
              const el = event.currentTarget;
              const start = el.selectionStart ?? 0;
              const end = el.selectionEnd ?? 0;
              const next = code.slice(0, start) + '    ' + code.slice(end);
              setCode(next);
              requestAnimationFrame(() => {
                if (codeRef.current) {
                  codeRef.current.selectionStart = start + 4;
                  codeRef.current.selectionEnd = start + 4;
                }
              });
            }
          };

          const applyResult = () => {
            if (!result || result.status !== 'done' || result.applied || result.ambiguous || result.empty) return;
            if (typeof result.fixed !== 'string' || !result.fixed.trim()) return;
            if (code !== result.source) return;
            const info = applyHunksInfo(result.source, result.hunks, result.decisions);
            if (info.accepted === 0 || info.empty || !info.text.trim()) return;
            setCode(info.text);
            setResult(prev => (prev ? { ...prev, applied: true, appliedCode: info.text } : prev));
            showToast(t('applyDone'));
          };

          const revertOriginal = () => {
            if (!result || !result.applied) return;
            setCode(result.source);
            setResult(prev => (prev ? { ...prev, applied: false } : prev));
            showToast(t('reverted'));
          };

          const copyFixedCode = () => {
            if (!result || result.status !== 'done' || result.empty || result.ambiguous) return;
            if (result.hunks && result.hunks.length > 0) {
              const info = applyHunksInfo(result.source, result.hunks, result.decisions);
              if (info.accepted === 0 || info.empty || !info.text.trim()) return;
              copyText(info.text, t('copiedCode'));
              return;
            }
            if (typeof result.fixed !== 'string' || !result.fixed.trim()) return;
            copyText(result.fixed, t('copiedCode'));
          };

          const chatButton = () => (chatAvailable
            ? h('button', { type: 'button', className: 'cm-btn', onClick: openChat }, h(Icon, { name: 'chat', size: 13 }), t('chatFallback'))
            : null);

          const renderResult = () => {
            if (!result) return null;
            const r = result;
            const actionLabel = t('act_' + r.action);
            const head = h('div', { className: 'cm-result-head' },
              h('div', null,
                h('h2', { className: 'cm-h2' }, t('resultTitle')),
                h('p', { className: 'cm-sub' }, actionLabel),
                modelRunLine(r.model) ? h('p', { className: 'cm-sub cm-model-run' }, modelRunLine(r.model)) : null
              ),
              h('button', { type: 'button', className: 'cm-icon-btn', onClick: closeResult, title: t('close'), 'aria-label': t('close') },
                h(Icon, { name: 'x', size: 15 })
              )
            );

            if (r.status === 'streaming') {
              return h('section', { className: 'cm-card cm-result', 'aria-busy': 'true' },
                head,
                h('div', { className: 'cm-result-body' },
                  h('div', { className: 'cm-result-status' },
                    h('span', { className: 'cm-spinner', 'aria-hidden': 'true' }),
                    h('div', null,
                      h('strong', null, t('thinking')),
                      h('span', null, t('thinkingNote'))
                    )
                  ),
                  r.raw ? h('pre', { className: 'cm-stream' }, r.raw) : null,
                  h('div', { className: 'cm-result-actions' },
                    h('button', { type: 'button', className: 'cm-btn', onClick: stopStream }, h(Icon, { name: 'stop', size: 13 }), t('stop'))
                  )
                )
              );
            }

            if (r.status === 'error') {
              return h('section', { className: 'cm-card cm-result' },
                head,
                h('div', { className: 'cm-result-body' },
                  h('div', { className: 'cm-result-status', role: 'alert' },
                    h('span', { style: { color: 'var(--cm-text-error)', display: 'inline-flex', flex: 'none' } }, h(Icon, { name: 'alert', size: 16 })),
                    h('div', null,
                      h('strong', null, r.stopped ? t('stopped') : t('resultTitle')),
                      h('span', null, r.error)
                    )
                  ),
                  r.raw ? h('pre', { className: 'cm-stream' }, r.raw) : null,
                  h('div', { className: 'cm-result-actions' },
                    h('button', { type: 'button', className: 'cm-btn cm-btn-primary', disabled: !code.trim(), onClick: () => askAi(r.action) }, h(Icon, { name: 'refresh', size: 13 }), t('retryAction')),
                    chatButton()
                  )
                )
              );
            }

            const isEdit = r.action === 'fix' || r.action === 'improve';

            if (!isEdit) {
              return h('section', { className: 'cm-card cm-result' },
                head,
                h('div', { className: 'cm-result-body' },
                  h(ReportView, { text: r.explanation || r.raw }),
                  h('div', { className: 'cm-result-actions' },
                    h('button', { type: 'button', className: 'cm-btn cm-btn-primary', disabled: !code.trim(), onClick: () => askAi('fix') }, h(Icon, { name: 'bolt', size: 13 }), t('act_fix')),
                    h('button', { type: 'button', className: 'cm-btn', onClick: () => copyText(r.explanation || r.raw, t('copiedCode')) }, h(Icon, { name: 'copy', size: 13 }), t('copyCode')),
                    chatButton()
                  ),
                  h('p', { className: 'cm-note' }, t('disclaimer'))
                )
              );
            }

            if (r.applied) {
              const canRevert = code === r.appliedCode;
              return h('section', { className: 'cm-card cm-result' },
                head,
                h('div', { className: 'cm-result-body' },
                  h('div', { className: 'cm-result-status', role: 'status' },
                    h('span', { style: { color: 'var(--cm-text-success)', display: 'inline-flex', flex: 'none' } }, h(Icon, { name: 'check', size: 16 })),
                    h('div', null, h('strong', null, t('applyDone')))
                  ),
                  r.explanation ? h(ReportView, { text: r.explanation }) : null,
                  h('div', { className: 'cm-result-actions' },
                    canRevert ? h('button', { type: 'button', className: 'cm-btn', onClick: revertOriginal }, h(Icon, { name: 'undo', size: 13 }), t('revertOriginal')) : null,
                    h('button', { type: 'button', className: 'cm-btn', onClick: () => copyText(code, t('copiedCode')) }, h(Icon, { name: 'copy', size: 13 }), t('copyCode')),
                    chatButton()
                  ),
                  h('p', { className: 'cm-note' }, t('disclaimer'))
                )
              );
            }

            if (r.fixed === null) {
              return h('section', { className: 'cm-card cm-result' },
                head,
                h('div', { className: 'cm-result-body' },
                  h('div', { className: 'cm-result-status', role: 'alert' },
                    h('span', { style: { color: 'var(--cm-text-warn)', display: 'inline-flex', flex: 'none' } }, h(Icon, { name: 'alert', size: 16 })),
                    h('span', null, t(r.ambiguous ? 'aiFormatUnclear' : (r.empty ? 'aiEmptyFix' : 'noCodeBlock')))
                  ),
                  r.explanation ? h(ReportView, { text: r.explanation }) : null,
                  h('div', { className: 'cm-result-actions' },
                    h('button', { type: 'button', className: 'cm-btn cm-btn-primary', disabled: !code.trim(), onClick: () => askAi(r.action) }, h(Icon, { name: 'refresh', size: 13 }), t('retryAction')),
                    chatButton()
                  )
                )
              );
            }

            if (!r.hunks.length) {
              return h('section', { className: 'cm-card cm-result' },
                head,
                h('div', { className: 'cm-result-body' },
                  h('div', { className: 'cm-result-status', role: 'status' },
                    h('span', { style: { color: 'var(--cm-text-success)', display: 'inline-flex', flex: 'none' } }, h(Icon, { name: 'check', size: 16 })),
                    h('div', null, h('strong', null, t('noChanges')))
                  ),
                  r.explanation ? h(ReportView, { text: r.explanation }) : null,
                  h('div', { className: 'cm-result-actions' },
                    h('button', { type: 'button', className: 'cm-btn', disabled: typeof r.fixed !== 'string' || !r.fixed.trim(), onClick: copyFixedCode }, h(Icon, { name: 'copy', size: 13 }), t('copyCode')),
                    chatButton()
                  ),
                  h('p', { className: 'cm-note' }, t('disclaimer'))
                )
              );
            }

            const stale = code !== r.source;
            const accepted = r.hunks.filter(hunk => r.decisions[hunk.id] === 'accept').length;
            const mergedInfo = applyHunksInfo(r.source, r.hunks, r.decisions);
            const merged = mergedInfo.text;
            const mergedBlocked = accepted === 0 || mergedInfo.empty || !merged.trim();
            const toggle = (id, value) => setResult(current => (current && current.status === 'done' && !current.applied
              ? { ...current, decisions: { ...current.decisions, [id]: value } }
              : current));
            const setAll = (value) => setResult(current => {
              if (!current || current.status !== 'done' || current.applied) return current;
              const decisions = {};
              current.hunks.forEach(hunk => { decisions[hunk.id] = value; });
              return { ...current, decisions };
            });
            const hunkLabel = (hunk) => {
              if (!hunk.removed.length) return fill(t('insertBefore'), { n: hunk.aStart + 1 });
              return fill(t('linesLabel'), { from: hunk.aStart + 1, to: hunk.aStart + hunk.removed.length });
            };

            return h('section', { className: 'cm-card cm-result' },
              head,
              h('div', { className: 'cm-result-body' },
                stale ? h('div', { className: 'cm-note', role: 'status' }, t('staleResult')) : null,
                h('div', { className: 'cm-change-list' },
                  h('div', { className: 'cm-change-bar' },
                    h('span', { className: 'cm-change-count' }, fill(t('changesFound'), { count: r.hunks.length }) + ' · ' + fill(t('acceptedCount'), { accepted, total: r.hunks.length })),
                    h('div', { className: 'cm-change-bar-actions' },
                      h('button', { type: 'button', className: 'cm-mini-btn', disabled: stale, onClick: () => setAll('accept') }, t('acceptAll')),
                      h('button', { type: 'button', className: 'cm-mini-btn', disabled: stale, onClick: () => setAll('reject') }, t('rejectAll'))
                    )
                  ),
                  r.hunks.map(hunk => h('div', { key: hunk.id, className: 'cm-hunk' },
                    h('div', { className: 'cm-hunk-head' },
                      h('span', null, hunkLabel(hunk)),
                      h('div', { className: 'cm-hunk-actions', role: 'group' },
                        h('button', {
                          type: 'button',
                          className: cx('cm-hunk-btn', 'is-accept', r.decisions[hunk.id] === 'accept' && 'is-on'),
                          'aria-pressed': r.decisions[hunk.id] === 'accept',
                          disabled: stale,
                          onClick: () => toggle(hunk.id, 'accept'),
                        }, t('accept')),
                        h('button', {
                          type: 'button',
                          className: cx('cm-hunk-btn', 'is-reject', r.decisions[hunk.id] === 'reject' && 'is-on'),
                          'aria-pressed': r.decisions[hunk.id] === 'reject',
                          disabled: stale,
                          onClick: () => toggle(hunk.id, 'reject'),
                        }, t('reject'))
                      )
                    ),
                    h('div', { className: 'cm-diff' },
                      hunk.removed.map((line, index) => h('div', { key: `d${index}`, className: 'cm-diff-line cm-diff-del' },
                        h('span', { className: 'cm-diff-ln' }, String(hunk.aStart + index + 1)),
                        h('span', { className: 'cm-diff-sign' }, '−'),
                        h('span', { className: 'cm-diff-code' }, line === '' ? ' ' : line)
                      )),
                      hunk.added.map((line, index) => h('div', { key: `a${index}`, className: 'cm-diff-line cm-diff-add' },
                        h('span', { className: 'cm-diff-ln' }, String(hunk.bStart + index + 1)),
                        h('span', { className: 'cm-diff-sign' }, '+'),
                        h('span', { className: 'cm-diff-code' }, line === '' ? ' ' : line)
                      ))
                    )
                  ))
                ),
                accepted > 0 && mergedInfo.empty
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' }, t('auditEmptyMerged'))
                  : null,
                h('details', { className: 'cm-details' },
                  h('summary', null, t('showFixedCode')),
                  h('pre', { className: 'cm-pre' }, merged)
                ),
                r.explanation ? h(ReportView, { text: r.explanation }) : null,
                mergedBlocked && accepted > 0 && !stale
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' }, t('auditEmptyMerged'))
                  : null,
                h('div', { className: 'cm-result-actions' },
                  h('button', { type: 'button', className: 'cm-btn cm-btn-primary', disabled: stale || mergedBlocked, onClick: applyResult }, h(Icon, { name: 'check', size: 13 }), t('applySelected')),
                  h('button', { type: 'button', className: 'cm-btn', disabled: stale || mergedBlocked, onClick: copyFixedCode }, h(Icon, { name: 'copy', size: 13 }), t('copyCode'))
                ),
                h('p', { className: 'cm-note' }, t('disclaimer'))
              )
            );
          };

          const lineCount = Math.max(1, code.split('\n').length);
          const lineNumbers = Array.from({ length: lineCount }, (_, index) => String(index + 1)).join('\n');
          const languageValue = CODE_LANGUAGES.includes(language) ? language : 'Other';

          const modeBar = h('div', { className: 'cm-panel-modes' },
            h('div', { className: 'cm-mode-tabs', role: 'tablist', 'aria-label': t('modeLabel') },
              h('button', {
                type: 'button',
                id: `${modeTabId}-code`,
                role: 'tab',
                'aria-controls': `${modePanelId}-code`,
                'aria-selected': mode === 'code',
                tabIndex: mode === 'code' ? 0 : -1,
                className: cx('cm-mode-btn', mode === 'code' && 'is-active'),
                onClick: () => setMode('code'),
                onKeyDown: event => onTablistKeyDown(event, activateModeTab),
              }, h(Icon, { name: 'code', size: 13 }), t('modeCode')),
              h('button', {
                type: 'button',
                id: `${modeTabId}-project`,
                role: 'tab',
                'aria-controls': `${modePanelId}-project`,
                'aria-selected': mode === 'project',
                tabIndex: mode === 'project' ? 0 : -1,
                className: cx('cm-mode-btn', mode === 'project' && 'is-active'),
                onClick: () => setMode('project'),
                onKeyDown: event => onTablistKeyDown(event, activateModeTab),
              }, h(Icon, { name: 'folder', size: 13 }), t('modeProject'))
            ),
            h('p', { className: 'cm-mode-hint' }, t(mode === 'code' ? 'modeHintCode' : 'modeHintProject'))
          );
          const codePanel = h('div', { className: cx('cm-work', !result && 'cm-work-solo') },
              h('section', { className: 'cm-card cm-editor-card' },
                h('div', { className: 'cm-editor-toolbar' },
                  h('span', { className: 'cm-editor-toolbar-title' }, t('editorLanguage')),
                  h('label', { className: 'cm-select-wrap' },
                    h('span', { className: 'cm-sr' }, t('langLabel')),
                    h('select', {
                      className: 'cm-select',
                      value: languageValue,
                      disabled: streaming,
                      'aria-label': t('langLabel'),
                      onChange: event => setLanguage(event.target.value),
                    }, CODE_LANGUAGES.concat('Other').map(value => h('option', { key: value, value }, value === 'Other' ? t('langOther') : value)))
                  ),
                  h('button', { type: 'button', className: 'cm-btn', disabled: streaming, onClick: () => fileRef.current && fileRef.current.click() },
                    h(Icon, { name: 'file', size: 13 }), t('openFile')
                  ),
                  h('button', { type: 'button', className: 'cm-btn', disabled: streaming, onClick: loadSample },
                    h(Icon, { name: 'spark', size: 13 }), t('loadSample')
                  ),
                  h('span', { className: 'cm-toolbar-spacer' }),
                  h('button', { type: 'button', className: 'cm-btn', disabled: streaming || (!code && !result), onClick: clearAll },
                    h(Icon, { name: 'trash', size: 13 }), t('clear')
                  ),
                  h('input', {
                    type: 'file',
                    ref: fileRef,
                    style: { display: 'none' },
                    accept: '.py,.pyw,.js,.mjs,.cjs,.jsx,.ts,.tsx,.c,.h,.cpp,.cc,.cxx,.hpp,.cs,.java,.go,.rs,.php,.lua,.luau,.txt,.md,.json,.sql,.html,.css',
                    onChange: onFileChange,
                  })
                ),
                h('div', { className: 'cm-editor-wrap' },
                  h('pre', { className: 'cm-gutter', ref: gutterRef, 'aria-hidden': 'true' }, lineNumbers),
                  h('textarea', {
                    className: 'cm-code-input',
                    ref: codeRef,
                    value: code,
                    readOnly: streaming,
                    spellCheck: false,
                    autoCapitalize: 'off',
                    autoCorrect: 'off',
                    wrap: 'off',
                    placeholder: t('editorPlaceholder'),
                    'aria-label': t('editorTitle'),
                    onChange: event => setCode(event.target.value),
                    onKeyDown: onCodeKeyDown,
                    onScroll: event => { if (gutterRef.current) gutterRef.current.scrollTop = event.target.scrollTop; },
                  })
                ),
                h(ModelSettingsPanel, { settings: modelSettings, disabled: streaming, scopeKind: 'fragments' }),
                h('div', { className: 'cm-actions' },
                  h('button', { type: 'button', className: 'cm-btn cm-btn-primary', disabled: !code.trim() || streaming || !modelReady, onClick: () => askAi('fix') },
                    h(Icon, { name: 'bolt', size: 14 }), t('act_fix')
                  ),
                  h('button', { type: 'button', className: 'cm-btn', disabled: !code.trim() || streaming || !modelReady, onClick: () => askAi('review') },
                    h(Icon, { name: 'review', size: 14 }), t('act_review')
                  ),
                  h('button', { type: 'button', className: 'cm-btn', disabled: !code.trim() || streaming || !modelReady, onClick: () => askAi('explain') },
                    h(Icon, { name: 'chat', size: 14 }), t('act_explain')
                  ),
                  h('button', { type: 'button', className: 'cm-btn', disabled: !code.trim() || streaming || !modelReady, onClick: () => askAi('improve') },
                    h(Icon, { name: 'spark', size: 14 }), t('act_improve')
                  ),
                  h('p', { className: 'cm-action-note' }, [t('workbenchHint'), t('modelNote'), t('disclaimer')].join(' · '))
                )
              ),
              renderResult()
          );
          const liveStatus = !result
            ? ''
            : result.status === 'streaming'
              ? t('thinking')
              : result.status === 'done'
                ? ((result.action === 'fix' || result.action === 'improve')
                  ? (result.applied || result.fixed === null || !Array.isArray(result.hunks) || result.hunks.length === 0
                    ? ''
                    : fill(t('changesFound'), { count: result.hunks.length }))
                  : t('resultReady'))
                : '';
          const codeModePanel = h('div', {
            key: 'mode-code',
            id: `${modePanelId}-code`,
            role: 'tabpanel',
            'aria-labelledby': `${modeTabId}-code`,
            hidden: mode !== 'code',
          }, mode === 'code' ? codePanel : null);
          const projectModePanel = h('div', {
            key: 'mode-project',
            id: `${modePanelId}-project`,
            role: 'tabpanel',
            'aria-labelledby': `${modeTabId}-project`,
            hidden: mode !== 'project',
          }, mode === 'project' ? h(ProjectAudit, { openChat, chatAvailable, workspaceItems, workBusy: busyNow }) : null);
          return h(React.Fragment, null,
            mode === 'project' ? null : h('div', {
              className: 'cm-live',
              role: 'status',
              'aria-live': 'polite',
              'aria-atomic': 'true',
            },
              h('div', { className: 'cm-sr' }, liveStatus),
              toast ? h('div', {
                className: 'cm-toast',
                onMouseEnter: () => pauseToast('hover'),
                onMouseLeave: () => resumeToast('hover'),
                onFocus: () => pauseToast('focus'),
                onBlur: event => {
                  if (event.relatedTarget && event.currentTarget && event.currentTarget.contains(event.relatedTarget)) return;
                  resumeToast('focus');
                },
              },
                h('span', null, toast),
                h('button', {
                  type: 'button',
                  className: 'cm-mini-btn',
                  onClick: dismissToast,
                }, t('dismiss'))
              ) : null
            ),
            modeBar,
            mode === 'project' ? projectModePanel : codeModePanel,
            mode === 'project' ? codeModePanel : projectModePanel
          );
        }

        function ProjectAudit({ openChat, chatAvailable, workspaceItems, workBusy = false }) {
          const [projects, setProjects] = useStoredValue(auditStore, 'audit.projects', null);
          const [projectLimits, setProjectLimits] = useStoredValue(auditStore, 'audit.projectLimits', null);
          const [loadingProjects, setLoadingProjects] = useStoredValue(auditStore, 'audit.loadingProjects', false);
          const [projectsError, setProjectsError] = useStoredValue(auditStore, 'audit.projectsError', '');
          const [project, setProject] = useStoredValue(auditStore, 'audit.project', '');
          const [filesData, setFilesData] = useStoredValue(auditStore, 'audit.filesData', null);
          const [loadingFiles, setLoadingFiles] = useStoredValue(auditStore, 'audit.loadingFiles', false);
          const [filesError, setFilesError] = useStoredValue(auditStore, 'audit.filesError', '');
          const [selected, setSelected] = useStoredValue(auditStore, 'audit.selected', {});
          const [query, setQuery] = useStoredValue(auditStore, 'audit.query', '');
          const [coverageFilter, setCoverageFilter] = useStoredValue(auditStore, 'audit.coverageFilter', 'all');
          const [question, setQuestion] = useStoredValue(auditStore, 'audit.question', '');
          const [verifySevere, setVerifySevere] = useStoredValue(auditStore, 'audit.verifySevere', false);
          const [run, setRun] = useStoredValue(auditStore, 'audit.run', null);
          const [toast, setToast] = useState('');
          const [customPath, setCustomPath] = useStoredValue(auditStore, 'audit.customPath', '');
          const [extraProjects, setExtraProjects] = useStoredValue(auditStore, 'audit.extraProjects', []);
          const [anchor, setAnchor] = useStoredValue(auditStore, 'audit.anchor', '');
          const [history, setHistory] = useStoredValue(auditStore, 'audit.history', null);
          const [historyLoading, setHistoryLoading] = useStoredValue(auditStore, 'audit.historyLoading', false);
          const [recovery, setRecovery] = useStoredValue(auditStore, 'audit.recovery', null);
          const blocked = Boolean(recovery && (recovery.blocking || recovery.corrupt));
          const [historyError, setHistoryError] = useStoredValue(auditStore, 'audit.historyError', '');
          const [viewed, setViewed] = useStoredValue(auditStore, 'audit.viewed', null);
          const [reportLoading, setReportLoading] = useStoredValue(auditStore, 'audit.reportLoading', '');
          const [confirmDelete, setConfirmDelete] = useStoredValue(auditStore, 'audit.confirmDelete', '');
          const [deleting, setDeleting] = useStoredValue(auditStore, 'audit.deleting', '');
          const [formRevision, setFormRevision] = useStoredValue(auditStore, 'audit.formRevision', 0);
          const [coverageWarning, setCoverageWarning] = useStoredValue(auditStore, 'audit.coverageWarning', '');
          const [cleanupWarning, setCleanupWarning] = useStoredValue(auditStore, 'audit.cleanupWarning', '');
          const [deleteDashboardWarning, setDeleteDashboardWarning] = useStoredValue(auditStore, 'audit.deleteDashboardWarning', '');
          const [cleanupBusy, setCleanupBusy] = useState(false);
          const [intent, setIntent] = useStoredValue(auditStore, 'audit.intent', null);
          const [linkNotice, setLinkNotice] = useStoredValue(auditStore, 'audit.linkNotice', '');
          const [limitNotice, setLimitNotice] = useState(null);
          const [launchingAudit, setLaunchingAudit] = useState(false);
          const [launchNotice, setLaunchNotice] = useState('');
          const launchingRef = useRef(false);
          const [confirmBasis, setConfirmBasis] = useState(null);
          const [focusedPath, setFocusedPath] = useState('');
          const [panelWidth, setPanelWidth] = useState(0);
          const [historyScope, setHistoryScope] = useStoredValue(auditStore, 'audit.historyScope', null);
          const [reading, setReading] = useState(false);
          const readerRef = useRef(null);
          const [dashboardBusy, setDashboardBusy] = useState(false);
          const rootRef = useRef(null);
          const deleteButtonsRef = useRef(new Map());
          const confirmYesRef = useRef(null);
          const ratingRef = useRef(null);
          const instanceRef = useRef(0);
          if (!instanceRef.current) instanceRef.current = ++auditRuntime.runSeq + Date.now();
          const workspaceItemsRef = useRef(workspaceItems);
          workspaceItemsRef.current = workspaceItems;
          const extraProjectsRef = useRef(extraProjects);
          extraProjectsRef.current = extraProjects;
          const projectRef = useRef(project);
          projectRef.current = project;
          const allProjects = buildProjectOptions(projects, workspaceItems, extraProjects);
          const selectedOption = allProjects.find(item => item.key === project) || null;
          const hasProject = Boolean(selectedOption && selectedOption.exists);
          const modelSettings = useModelSettings({
            scope: 'project',
            project: selectedOption ? selectedOption.name : '',
            projectPath: selectedOption && selectedOption.source !== 'book' ? selectedOption.path : '',
            enabled: hasProject,
          });
          const modelReady = modelSettings.ready;
          const modelSelection = modelSettings.selection;
          const modelSelectionSig = modelSelectionSignature(modelSelection);
          const modelFileKey = `${project}\n${modelSelectionSig}`;
          const filesFresh = Boolean(
            filesData
            && filesData.projectKey === project
            && filesData.modelFileKey === modelFileKey
            // A legacy server that does not report the model in project-files
            // is still accepted; the selection signature above already ties
            // the cached response to the current request.
            && (!filesData.model || sameModelEffective(filesData.model, modelSettings.effective))
          );
          const filesView = filesFresh ? filesData : null;
          const running = Boolean(run && run.status === 'running');
          const wasRunningRef = useRef(false);
          useEffect(() => {
            if (running) {
              wasRunningRef.current = true;
            } else if (wasRunningRef.current) {
              wasRunningRef.current = false;
              modelSettings.setRunOnce(null);
            }
          }, [running, modelSettings.setRunOnce]);
          const narrowPanel = panelWidth > 0 && panelWidth <= 720;
          const widePanel = panelWidth > 720;
          const projectLabel = hasProject ? projectName(selectedOption.name, t) : '';
          const normalizeName = name => String(name || '').trim().toLowerCase();
          const ambiguousName = (name, options = allProjects) => options.filter(option =>
            normalizeName(option.name) === normalizeName(name)).length > 1;
          const scope = historyScope === null ? (hasProject ? selectedOption.name : '') : historyScope;
          const showAll = !scope;
          const uncertainScope = scope && ambiguousName(scope);
          const inScope = item => showAll || (!uncertainScope && normalizeName(item.project) === normalizeName(scope));
          const historyItems = Array.isArray(history) ? history.filter(inScope) : [];
          const isReading = reading && Boolean(viewed || (run && run.report && !running));
          useEffect(() => {
            if (!isReading && reading) setReading(false);
          }, [isReading, reading]);
          useEffect(() => {
            if (confirmDelete && !deleting && Array.isArray(history)
                && !historyItems.some(item => item.reportPath === confirmDelete)) {
              setConfirmDelete('');
              setConfirmBasis(null);
            }
          }, [confirmDelete, deleting, history, scope, projects, workspaceItems, extraProjects]);

          const { showToast, pauseToast, resumeToast, dismissToast } = useToastController(toast, setToast, 5000);

          const pluralText = (base, count, vars) => {
            const category = pluralCategory(currentLocaleTag(), count);
            const suffix = category === 'one' ? 'One' : category === 'few' ? 'Few' : 'Many';
            const key = `${base}${suffix}`;
            const template = t(key) !== key ? t(key) : t(base);
            return fill(template, vars);
          };

          const markFormChanged = () => {
            setFormRevision(value => (Number(value) || 0) + 1);
          };

          const projectModelSettings = {
            ...modelSettings,
            setRunOnce: (value) => {
              setLaunchNotice('');
              modelSettings.setRunOnce(value);
            },
            saveSelection: async (selection) => {
              setLaunchNotice('');
              const saved = await modelSettings.saveSelection(selection);
              if (saved) markFormChanged();
              return saved;
            },
            clearPreference: async () => {
              setLaunchNotice('');
              const cleared = await modelSettings.clearPreference();
              if (cleared) markFormChanged();
              return cleared;
            },
          };

          const openDeleteConfirm = (item) => {
            setConfirmBasis({
              reportPath: item.reportPath,
              version: item.version || '',
              project: item.project,
              topic: item.topic,
              title: item.title,
              date: item.date,
              ts: item.ts,
              mentor: item.mentor,
              linkStatus: item.linkStatus || '',
              linkReason: item.linkReason || '',
            });
            setConfirmDelete(item.reportPath);
            requestAnimationFrame(() => {
              const node = confirmYesRef.current;
              if (node && typeof node.focus === 'function') node.focus();
            });
          };

          const cancelDeleteConfirm = (reportPath) => {
            setConfirmDelete('');
            setConfirmBasis(null);
            requestAnimationFrame(() => {
              const node = deleteButtonsRef.current.get(reportPath);
              if (node && typeof node.focus === 'function') node.focus();
            });
          };

          const scrollToResult = () => {
            const node = document.getElementById('cm-audit-result');
            if (!node) return;
        if (typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
            if (typeof node.focus === 'function') node.focus({ preventScroll: true });
          };

          const focusRating = () => {
            const node = ratingRef.current;
            if (!node) return;
        if (typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
            const input = typeof node.querySelector === 'function' ? node.querySelector('input') : null;
            if (input && typeof input.focus === 'function') input.focus({ preventScroll: true });
          };

          useEffect(() => {
            auditRuntime.viewSeq += 1;
            if (projects === null && !loadingProjects) loadProjects(projectRef.current);
            loadHistory(!auditStore.get('audit.intent')?.value);
          return () => {
            auditRuntime.viewSeq += 1;
            if (auditRuntime.toastTimer) clearTimeout(auditRuntime.toastTimer);
          };
          }, []);

          useEffect(() => {
            const node = rootRef.current;
            const measure = (nextWidth) => {
              let width = typeof nextWidth === 'number' && Number.isFinite(nextWidth) ? nextWidth : 0;
              if (!width && node) {
                if (typeof node.getBoundingClientRect === 'function') {
                  const rect = node.getBoundingClientRect();
                  width = rect && Number.isFinite(rect.width) ? rect.width : 0;
                }
                if (!width && Number.isFinite(node.clientWidth)) width = node.clientWidth;
              }
              if (!width && typeof window !== 'undefined' && Number.isFinite(window.innerWidth)) width = window.innerWidth;
              if (width > 0) setPanelWidth(Math.round(width));
            };
            measure();
            let observer = null;
            if (node && typeof ResizeObserver === 'function') {
              observer = new ResizeObserver((entries) => {
                const entry = Array.isArray(entries) && entries.length > 0 ? entries[0] : null;
                const rect = entry && entry.contentRect ? entry.contentRect : null;
                if (rect && Number.isFinite(rect.width)) measure(rect.width);
                else measure();
              });
              try { observer.observe(node); } catch {}
            }
            if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
              window.addEventListener('resize', measure);
            }
            return () => {
              if (observer) { try { observer.disconnect(); } catch {} }
              if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
                window.removeEventListener('resize', measure);
              }
            };
          }, []);

          useEffect(() => {
            if (!intent || !intent.token) return undefined;
            if ((projects === null && !projectsError) || loadingProjects) return undefined;
            let cancelled = false;
            const token = intent.token;
            const currentIntent = () => {
              const entry = auditStore.get('audit.intent');
              return entry && entry.value ? entry.value : null;
            };
            const currentRun = () => {
              const entry = auditStore.get('audit.run');
              return entry && entry.value ? entry.value : null;
            };
            const runAtStart = currentRun();
            const runIdAtStart = runAtStart ? (runAtStart.runId || '') : '';
            const reportSeqAtStart = auditRuntime.reportSeq;
            const viewGenAtStart = ++auditRuntime.viewSeq;
            const fresh = () => {
              if (cancelled) return false;
              const current = currentIntent();
              if (!current || current.token !== token) return false;
              const runNow = currentRun();
              if (runNow && runNow.status === 'running') return false;
              if ((runNow ? (runNow.runId || '') : '') !== runIdAtStart) return false;
              if (auditRuntime.reportSeq !== reportSeqAtStart) return false;
              if (auditRuntime.viewSeq !== viewGenAtStart) return false;
              return true;
            };
            const showHistory = async (request, noticeKey) => {
              setReading(false);
              setHistoryScope(request.project || '');
              if (noticeKey) {
                setLinkNotice(t(noticeKey));
                showToast(t(noticeKey));
              }
              if (fresh()) {
                await new Promise(resolve => requestAnimationFrame(resolve));
                if (!fresh()) return;
                const node = rootRef.current?.querySelector('.cm-audit-history');
                if (node) {
                  node.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
                  node.focus({ preventScroll: true });
                }
              }
            };
            (async () => {
              try {
                if (intent.reportPath) {
                  const list = await loadHistory(false);
                  if (!fresh()) return;
                  if (list === null) {
                    await showHistory(intent, 'auditHistoryError');
                    return;
                  }
                  const item = Array.isArray(list)
                    ? list.find(entry => entry.reportPath === intent.reportPath)
                    : null;
                  const itemStatus = String((item && item.linkStatus) || '').toLowerCase();
                  const intendedStatus = String(intent.reportLinkStatus || '').toLowerCase();
                  if (!item || intendedStatus !== 'linked' || itemStatus !== 'linked') {
                    const key = linkReasonKey(itemStatus || intendedStatus, (item && item.linkReason) || intent.reportLinkReason)
                      || 'auditLinkMissing';
                    await showHistory(intent, key);
                    return;
                  }
                  if (typeof item.version !== 'string' || !item.version) {
                    await showHistory(intent, 'auditVersionChanged');
                    return;
                  }
                  if (intent.reportVersion && intent.reportVersion !== item.version) {
                    await showHistory(intent, 'auditVersionChanged');
                    return;
                  }
                  openAudit(item, intent.reportVersion || item.version);
                } else {
                  if (!fresh()) return;
                  const noticeKey = linkReasonKey(intent.reportLinkStatus || intent.linkStatus, intent.reportLinkReason || intent.linkReason);
                  await showHistory(intent, noticeKey);
                }
              } catch {
                if (fresh()) {
                  setLinkNotice(t('auditLinkNotFound'));
                  showToast(t('auditLinkNotFound'));
                }
              } finally {
                const latest = currentIntent();
                if (latest && latest.token === token) {
                  setIntent(null);
                }
              }
            })();
            return () => { cancelled = true; };
          }, [intent && intent.token, projects, loadingProjects]);

          useEffect(() => {
            setFilesError('');
          }, [modelFileKey]);

          useEffect(() => {
            if (loadingProjects) return;
            if (projects === null && !projectsError) return;
            // Never request files or launch for a scope whose model settings
            // are still loading, failed to load, or were changed without a
            // fresh read. The same effect reloads limits when the model or
            // the "only this run" choice changes.
            if (!modelReady) return;
            const current = allProjects.find(item => item.key === project && item.exists);
            if (current) {
              if (!filesFresh && !loadingFiles && !filesError) {
                loadFilesOption(current, {
                  keepView: Boolean(filesData && filesData.projectKey === project),
                  modelSelection,
                  selectionSignature: modelSelectionSig,
                });
              }
              return;
            }
            const first = allProjects.find(item => item.exists);
            if (!first) return;
            if (project !== first.key) setProject(first.key);
            if (!loadingFiles && !filesError) {
              loadFilesOption(first, { modelSelection, selectionSignature: modelSelectionSig });
            }
          }, [projects, workspaceItems, extraProjects, loadingProjects, modelReady, modelFileKey, filesFresh, filesError, loadingFiles, project]);

          async function loadProjects(preferredKey) {
            const seq = ++auditRuntime.projectsSeq;
            setLoadingProjects(true);
            setProjectsError('');
            try {
              const response = await fetch(PROJECTS_API, {
                method: 'GET',
                headers: { accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
              });
              if (!response.ok) throw new Error(`http-${response.status}`);
              const payload = await response.json();
              if (!payload || !Array.isArray(payload.projects)) throw new Error('bad-payload');
              if (seq !== auditRuntime.projectsSeq) return;
              setProjects(payload.projects);
              if (payload.limits) setProjectLimits(payload.limits);
              const merged = buildProjectOptions(payload.projects, workspaceItemsRef.current, extraProjectsRef.current);
              const wanted = (preferredKey && merged.find(item => item.key === preferredKey && item.exists))
                || merged.find(item => item.exists)
                || null;
              if (wanted) {
                auditRuntime.viewSeq += 1;
                setProject(wanted.key);
                // A project switch changes the settings scope, so the reload
                // effect fetches files after that scope's settings resolve.
                if (wanted.key === project) loadFilesOption(wanted);
              } else {
                auditRuntime.viewSeq += 1;
                auditRuntime.filesSeq += 1;
                setProject('');
                setFilesData(null);
                setSelected({});
                setAnchor('');
                setFilesError('');
                setLoadingFiles(false);
              }
            } catch {
              if (seq !== auditRuntime.projectsSeq) return;
              setProjectsError(t('auditProjectsError'));
            } finally {
              if (seq === auditRuntime.projectsSeq) setLoadingProjects(false);
            }
          }

          async function loadFilesOption(option, options = {}) {
            if (!option || !option.exists) return false;
            if (!modelReady) return false;
            const keepView = Boolean(options.keepView);
            const selection = options.modelSelection || modelSettings.selection;
            const selectionSig = options.selectionSignature || modelSelectionSignature(selection);
            const fileKey = `${option.key}\n${selectionSig}`;
            const seq = ++auditRuntime.filesSeq;
            setLoadingFiles(true);
            setFilesError('');
            setFilesData(null);
            setLimitNotice(null);
            if (!keepView) {
              setSelected({});
              setAnchor('');
              setQuery('');
              setCoverageFilter('all');
              setLinkNotice('');
            }
            try {
              const params = new URLSearchParams({ project: option.name });
              if (option.source !== 'book') params.set('projectPath', option.path);
              params.set('modelSelection', JSON.stringify(selection));
              const response = await fetch(`${PROJECT_FILES_API}?${params.toString()}`, {
                method: 'GET',
                headers: { accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
              });
              let payload = null;
              try { payload = await response.json(); } catch {}
              if (!response.ok) {
                const message = payload && typeof payload.message === 'string' && payload.message
                  ? payload.message
                  : t('auditFilesError');
                const failure = new Error(message);
                failure.code = payload && typeof payload.error === 'string' ? payload.error : '';
                throw failure;
              }
              if (!payload || !Array.isArray(payload.files)) throw new Error(t('auditFilesError'));
              if (seq !== auditRuntime.filesSeq) return false;
              setFilesData({ ...payload, projectKey: option.key, modelFileKey: fileKey });
              if (payload.coverageUnavailable || payload.trusted === false) setCoverageFilter('all');
              if (payload.limits) setProjectLimits(payload.limits);
              return true;
            } catch (reason) {
              if (seq !== auditRuntime.filesSeq) return false;
              if (reason && reason.code === 'model-selection-changed') modelSettings.reload();
              setFilesError((reason && reason.message) || t('auditFilesError'));
              return false;
            } finally {
              if (seq === auditRuntime.filesSeq) setLoadingFiles(false);
            }
          }

          async function loadHistory(autoOpen) {
            const seq = ++auditRuntime.historySeq;
            const autoOpenSeq = auditRuntime.reportSeq;
            const autoOpenView = auditRuntime.viewSeq;
            const autoOpenRun = (() => {
              const entry = auditStore.get('audit.run');
              return entry && entry.value ? (entry.value.runId || '') : '';
            })();
            setHistoryLoading(true);
            setHistoryError('');
            try {
              const response = await fetch(AUDITS_API, {
                method: 'GET',
                headers: { accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
              });
              if (!response.ok) throw new Error(`http-${response.status}`);
              const payload = await response.json();
              if (!payload || !Array.isArray(payload.audits)) throw new Error('bad-payload');
              if (seq !== auditRuntime.historySeq) return null;
              setRecovery(payload.recovery || null);
              setHistory(payload.audits);
              if (autoOpen) {
                const viewedEntry = auditStore.get('audit.viewed');
                const runEntry = auditStore.get('audit.run');
                const hasViewed = Boolean(viewedEntry && viewedEntry.value);
                const hasRun = Boolean(runEntry && runEntry.value);
                const currentRun = runEntry && runEntry.value ? (runEntry.value.runId || '') : '';
                const intentEntry = auditStore.get('audit.intent');
                const hasIntent = Boolean(intentEntry && intentEntry.value);
                const stillFresh = auditRuntime.reportSeq === autoOpenSeq
                  && auditRuntime.viewSeq === autoOpenView
                  && currentRun === autoOpenRun && !hasIntent;
                if (seq === auditRuntime.historySeq && !hasViewed && !hasRun && stillFresh) {
                  const choices = auditStore.get('audit.projects');
                  const current = auditStore.get('audit.project');
                  const options = buildProjectOptions(choices && choices.value, workspaceItemsRef.current, extraProjectsRef.current);
                  const selected = options.find(option => current && option.key === current.value && option.exists);
                  const name = selected && normalizeName(selected.name);
                  const unique = name && !ambiguousName(name, options);
                  const filter = auditStore.get('audit.historyScope')?.value;
                  const first = unique && (!filter || normalizeName(filter) === name) && payload.audits.find(item => normalizeName(item.project) === name);
                  if (first) openAudit(first);
                }
              }
              return payload.audits;
            } catch {
              if (seq === auditRuntime.historySeq) setHistoryError(t('auditHistoryError'));
              return null;
            } finally {
              if (seq === auditRuntime.historySeq) setHistoryLoading(false);
            }
          }

          async function openAudit(item, expectedVersion) {
            if (!item || !item.reportPath) return;
            const expected = typeof expectedVersion === 'string' && expectedVersion
              ? expectedVersion
              : (typeof item.version === 'string' ? item.version : '');
            const runEntry = auditStore.get('audit.run');
            if (runEntry && runEntry.value && runEntry.value.status === 'running') return;
            const runAtStart = runEntry && runEntry.value ? (runEntry.value.runId || '') : '';
            const viewAtStart = auditRuntime.viewSeq;
            const seq = ++auditRuntime.reportSeq;
            setReportLoading(item.reportPath);
            setLinkNotice('');
            try {
              const response = await fetch(`${AUDIT_FILE_API}?report=${encodeURIComponent(item.reportPath)}`, {
                method: 'GET',
                headers: { accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
              });
              const payload = await response.json().catch(() => null);
              if (!response.ok) {
                throw new Error(payload && payload.message ? payload.message : t('auditOpenError'));
              }
              if (!payload || typeof payload.text !== 'string' || !payload.audit) {
                throw new Error(t('auditOpenError'));
              }
              if (seq !== auditRuntime.reportSeq) return;
              const currentRunEntry = auditStore.get('audit.run');
              if (currentRunEntry && currentRunEntry.value) {
                const currentRun = currentRunEntry.value;
                if (currentRun.status === 'running' || (currentRun.runId || '') !== runAtStart) return;
              }
              if (auditRuntime.viewSeq !== viewAtStart) return;
              setRecovery(payload.recovery || null);
              const payloadReportPath = typeof payload.reportPath === 'string' && payload.reportPath
                ? payload.reportPath
                : item.reportPath;
              const payloadVersion = typeof payload.version === 'string' ? payload.version : '';
              if (payloadReportPath !== item.reportPath || (expected && payloadVersion !== expected)) {
                const entry = auditStore.get('audit.viewed');
                const viewedNow = entry && entry.value ? entry.value : null;
                if (viewedNow && viewedNow.reportPath === item.reportPath) setViewed(null);
                setConfirmDelete('');
                setConfirmBasis(null);
                loadHistory(false);
                showToast(t('auditVersionChanged'));
                return;
              }
              const audit = payload.audit && typeof payload.audit === 'object' ? payload.audit : {};
              setViewed({
                ...audit,
                text: payload.text,
                evidenceMarkdown: payload.evidenceMarkdown,
                version: typeof payload.version === 'string' ? payload.version : '',
                documentVersion: typeof payload.documentVersion === 'string' ? payload.documentVersion : '',
                linkStatus: payload.linkStatus || audit.linkStatus || '',
                linkVia: payload.linkVia || audit.linkVia || '',
                linkReason: payload.linkReason || audit.linkReason || '',
                snapshot: payload.snapshot && typeof payload.snapshot === 'object' ? payload.snapshot : null,
                evidence: payload.evidence && typeof payload.evidence === 'object'
                  ? payload.evidence
                  : (payload.snapshot && payload.snapshot.evidence && typeof payload.snapshot.evidence === 'object'
                    ? payload.snapshot.evidence
                    : (audit.evidence && typeof audit.evidence === 'object' ? audit.evidence : null)),
                fileCount: typeof payload.fileCount === 'number'
                  ? payload.fileCount
                  : (typeof audit.fileCount === 'number' ? audit.fileCount : undefined),
              });
              setRun(null);
              setConfirmDelete('');
              setConfirmBasis(null);
            } catch (reason) {
              if (seq !== auditRuntime.reportSeq) return;
              if (auditRuntime.viewSeq === viewAtStart) {
                showToast((reason && reason.message) || t('auditOpenError'));
              }
            } finally {
              if (seq === auditRuntime.reportSeq) setReportLoading('');
            }
          }

          function handleRated(payload) {
            if (!payload || !payload.reportPath) return;
            const payloadVersion = typeof payload.version === 'string' ? payload.version : '';
            const warnings = Array.isArray(payload.warnings) ? payload.warnings : [];
            const disputed = Boolean(payload.ambiguous || payload.conflict || payload.disputedScoresPreserved);
            const dashboardFailed = Boolean(payload.dashboard && payload.dashboard.ok === false);
            const dashboardMessage = dashboardFailed
              ? (payload.dashboard.message || payload.dashboard.error || '')
              : '';
            if (viewed && viewed.reportPath === payload.reportPath) {
              setViewed(current => (current && current.reportPath === payload.reportPath
                ? {
                    ...current,
                    mentor: payload.mentor,
                    mentorBy: payload.mentorBy || 'user',
                    ratingSource: payload.ratingSource || current.ratingSource,
                    reviewer: payload.reviewer || '',
                    selfScore: payload.selfScore !== undefined ? payload.selfScore : current.selfScore,
                    ordinaryScore: payload.ordinaryScore !== undefined ? payload.ordinaryScore : current.ordinaryScore,
                    scoreConflict: Boolean(payload.scoreConflict),
                    version: payloadVersion || current.version,
                    linkStatus: payload.linkStatus || current.linkStatus || 'linked',
                    linkVia: payload.linkVia || current.linkVia || 'explicit',
                    executor: payload.executor !== undefined ? payload.executor : current.executor,
                    executorSource: payload.executorSource !== undefined ? payload.executorSource : current.executorSource,
                    channel: payload.channel !== undefined ? payload.channel : current.channel,
                    provider: payload.provider !== undefined ? payload.provider : current.provider,
                    model: payload.model !== undefined ? payload.model : current.model,
                    pluginVersion: payload.pluginVersion !== undefined ? payload.pluginVersion : current.pluginVersion,
                    hasScore: payload.hasScore !== undefined ? payload.hasScore : current.hasScore,
                    dashboardWarning: dashboardMessage,
                    disputedWarning: disputed ? t('auditDisputedPreserved') : '',
                  }
                : current));
            }
            if (run && run.saved && run.saved.reportPath === payload.reportPath) {
              setRun(current => (current ? {
                ...current,
                dashboardWarning: dashboardMessage,
                disputedWarning: disputed ? t('auditDisputedPreserved') : '',
              } : current));
            }
            if (disputed) setLinkNotice(t('auditDisputedPreserved'));
            setHistory(current => (Array.isArray(current) ? current.map(item => (
              item.reportPath === payload.reportPath
                ? {
                    ...item,
                    mentor: payload.mentor,
                    mentorBy: payload.mentorBy || 'user',
                    ratingSource: payload.ratingSource || item.ratingSource,
                    reviewer: payload.reviewer || '',
                    selfScore: payload.selfScore !== undefined ? payload.selfScore : item.selfScore,
                    ordinaryScore: payload.ordinaryScore !== undefined ? payload.ordinaryScore : item.ordinaryScore,
                    scoreConflict: Boolean(payload.scoreConflict),
                    hasRecord: true,
                    version: payloadVersion || item.version,
                    linkStatus: payload.linkStatus || item.linkStatus || 'linked',
                    linkVia: payload.linkVia || item.linkVia || 'explicit',
                    executor: payload.executor !== undefined ? payload.executor : item.executor,
                    executorSource: payload.executorSource !== undefined ? payload.executorSource : item.executorSource,
                    channel: payload.channel !== undefined ? payload.channel : item.channel,
                    provider: payload.provider !== undefined ? payload.provider : item.provider,
                    model: payload.model !== undefined ? payload.model : item.model,
                    pluginVersion: payload.pluginVersion !== undefined ? payload.pluginVersion : item.pluginVersion,
                    hasScore: payload.hasScore !== undefined ? payload.hasScore : item.hasScore,
                  }
                : item
            )) : current));
            if (warnings.includes('coverage-cleanup-failed')) setCoverageWarning(t('auditDeleteCoverageWarn'));
            loadHistory(false);
          }

          async function handleVersionConflict(payload, code, reportPath) {
            const viewedEntry = auditStore.get('audit.viewed');
            const viewedNow = viewedEntry && viewedEntry.value ? viewedEntry.value : null;
            const runEntry = auditStore.get('audit.run');
            const runNow = runEntry && runEntry.value ? runEntry.value : null;
            const targetPath = typeof reportPath === 'string' && reportPath
              ? reportPath
              : ((viewedNow && viewedNow.reportPath)
                || (runNow && runNow.saved && runNow.saved.reportPath)
                || '');
            const viewAtConflict = auditRuntime.viewSeq;
            const projectAtConflict = (() => {
              const entry = auditStore.get('audit.project');
              return entry && entry.value ? entry.value : '';
            })();
            const reopenViewed = Boolean(targetPath && viewedNow && viewedNow.reportPath === targetPath);
            if (confirmDelete && (!reportPath || confirmBasis?.reportPath === reportPath)) {
              setConfirmDelete('');
              setConfirmBasis(null);
            }
            if (reopenViewed) setViewed(null);
            const message = code === 'version-conflict'
              ? t('auditVersionChanged')
              : ((payload && payload.message) || t('auditVersionChanged'));
            showToast(message);
            const audits = await loadHistory(false);
            if (!reopenViewed || auditRuntime.viewSeq !== viewAtConflict) return;
            const projectNow = (() => {
              const entry = auditStore.get('audit.project');
              return entry && entry.value ? entry.value : '';
            })();
            if (projectNow !== projectAtConflict) return;
            const latestViewedEntry = auditStore.get('audit.viewed');
            const latestViewed = latestViewedEntry && latestViewedEntry.value ? latestViewedEntry.value : null;
            if (latestViewed) return;
            const latestRunEntry = auditStore.get('audit.run');
            const latestRun = latestRunEntry && latestRunEntry.value ? latestRunEntry.value : null;
            if (latestRun && latestRun.status === 'running') return;
            if (runNow && latestRun && (latestRun.runId || '') !== (runNow.runId || '')) return;
            const updated = Array.isArray(audits)
              ? audits.find(item => item && item.reportPath === targetPath)
              : null;
            if (updated) await openAudit(updated);
          }

          async function removeAudit(item) {
            if (!item || !item.reportPath || deleting) return;
            const target = confirmBasis && confirmBasis.reportPath === item.reportPath
              ? confirmBasis
              : item;
            const version = typeof target.version === 'string' ? target.version : '';
            if (!version) {
              setConfirmDelete('');
              setConfirmBasis(null);
              loadHistory(false);
              showToast(t('auditVersionChanged'));
              return;
            }
            const viewGenAtDelete = auditRuntime.viewSeq;
            const projectAtDelete = (() => {
              const entry = auditStore.get('audit.project');
              return entry && entry.value ? entry.value : '';
            })();
            const sameView = () => auditRuntime.viewSeq === viewGenAtDelete;
            setDeleting(target.reportPath);
            try {
              if (auditRuntime.controller) return;
              const response = await fetch(AUDIT_DELETE_API, {
                method: 'POST',
                headers: { 'content-type': 'application/json', accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
                body: JSON.stringify({ reportPath: target.reportPath, version }),
              });
              const payload = await response.json().catch(() => null);
              if (!response || !response.ok) {
                const code = payload && typeof payload.error === 'string' ? payload.error : '';
                if (response && response.status === 409) {
                  if (code === 'version-conflict' || code === 'version-required'
                    || code === 'ambiguous-link' || code === 'conflict-link') {
                    if (sameView()) handleVersionConflict(payload || {}, code, target.reportPath);
                    else loadHistory(false);
                    return;
                  }
                  throw new Error(payload && payload.message ? payload.message : t('auditHistoryDeleteError'));
                }
                if (response && response.status === 503) {
                  throw new Error((payload && payload.message) || t('auditStorageBusy'));
                }
                throw new Error(payload && payload.message ? payload.message : t('auditHistoryDeleteError'));
              }
              const warnings = payload && Array.isArray(payload.warnings) ? payload.warnings : [];
              const disputed = Boolean(payload && (payload.ambiguous || payload.conflict || payload.disputedScoresPreserved));
              const dashboardFailed = Boolean(payload && payload.dashboard && payload.dashboard.ok === false);
              const dashboardMessage = dashboardFailed
                ? (payload.dashboard.message || payload.dashboard.error || '')
                : '';
              const cleanupPending = warnings.includes('cleanup-pending');
              if (sameView()) {
                if (warnings.includes('coverage-cleanup-failed')) {
                  setCoverageWarning(t('auditDeleteCoverageWarn'));
                } else {
                  setCoverageWarning('');
                }
                setCleanupWarning(cleanupPending ? t('auditDeleteCleanupPending') : '');
                setDeleteDashboardWarning(dashboardFailed
                  ? (dashboardMessage
                    ? fill(t('auditDeleteDashboardWarn'), { message: dashboardMessage })
                    : t('auditDeleteDashboardWarnGeneric'))
                  : '');
                setConfirmDelete('');
                setConfirmBasis(null);
              }
              const viewedEntry = auditStore.get('audit.viewed');
              const runEntry = auditStore.get('audit.run');
              const viewedNow = viewedEntry && viewedEntry.value ? viewedEntry.value : null;
              const runNow = runEntry && runEntry.value ? runEntry.value : null;
              const removedViewed = Boolean(viewedNow && viewedNow.reportPath === target.reportPath);
              const removedRun = Boolean(runNow && runNow.saved && runNow.saved.reportPath === target.reportPath);
              if (removedViewed && sameView()) setViewed(null);
              if (removedRun && sameView()) setRun(null);
              const remaining = await loadHistory(false);
              if (!sameView()) return;
              const latestViewedEntry = auditStore.get('audit.viewed');
              const latestRunEntry = auditStore.get('audit.run');
              const latestViewed = latestViewedEntry && latestViewedEntry.value ? latestViewedEntry.value : null;
              const latestRun = latestRunEntry && latestRunEntry.value ? latestRunEntry.value : null;
              const projectNow = (() => {
                const entry = auditStore.get('audit.project');
                return entry && entry.value ? entry.value : '';
              })();
              const sameProject = projectNow === projectAtDelete;
              if (sameProject && !latestViewed && !(latestRun && latestRun.status === 'running')
                && (!latestRun || removedRun) && remaining && remaining.length > 0) {
                const next = remaining.find(inScope);
                if (next) openAudit(next);
              }
              const optionNow = buildProjectOptions(projects, workspaceItemsRef.current, extraProjectsRef.current)
                .find(option => option.key === projectNow) || null;
              if (sameProject && optionNow && optionNow.exists && !(latestRun && latestRun.status === 'running')) {
                await loadFilesOption(optionNow, { keepView: true });
              }
              if (disputed) {
                setLinkNotice(t('auditDisputedPreserved'));
                showToast(t('auditDisputedPreserved'));
              } else if (dashboardFailed) {
                showToast(dashboardMessage
                  ? fill(t('auditDeleteDashboardWarn'), { message: dashboardMessage })
                  : t('auditDeleteDashboardWarnGeneric'));
              } else if (cleanupPending) {
                showToast(t('auditDeleteCleanupPending'));
              } else {
                showToast(t('auditHistoryDeleted'));
              }
            } catch (reason) {
              if (sameView()) showToast((reason && reason.message) || t('auditHistoryDeleteError'));
            } finally {
              const delEntry = auditStore.get('audit.deleting');
              if (!delEntry || delEntry.value === target.reportPath) setDeleting('');
            }
          }

          async function refreshCoverage() {
            if (!selectedOption || !selectedOption.exists || running || loadingFiles) return;
            const viewAtStart = auditRuntime.viewSeq;
            const ok = await loadFilesOption(selectedOption, { keepView: true });
            if (ok && auditRuntime.viewSeq === viewAtStart) {
              setCoverageWarning('');
              setViewed(current => (current ? { ...current, coverageWarning: '' } : current));
              setRun(current => {
                if (!current) return current;
                return {
                  ...current,
                  coverageError: '',
                  ...(Array.isArray(current.warnings)
                    ? { warnings: current.warnings.filter(entry => entry !== 'coverageError' && !(entry && entry.code === 'coverageError')) }
                    : {}),
                  ...(current.saved && current.saved.coverageWarning
                    ? { saved: { ...current.saved, coverageWarning: '' } }
                    : {}),
                };
              });
            }
          }

          async function retryCleanup() {
            if (cleanupBusy || running) return;
            setCleanupBusy(true);
            try {
              const response = await fetch(RETRY_CLEANUP_API, {
                method: 'POST',
                headers: { 'content-type': 'application/json', accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
                body: '{}',
              });
              const payload = await response.json().catch(() => null);
              if (!response.ok || !payload || payload.ok === false) {
                throw new Error((payload && payload.message) || t('auditCleanupRetryError'));
              }
              setCleanupWarning('');
              setCoverageWarning('');
              showToast(t('auditCleanupRetried'));
              if (selectedOption && selectedOption.exists) {
                await loadFilesOption(selectedOption, { keepView: true });
              }
            } catch (reason) {
              showToast((reason && reason.message) || t('auditCleanupRetryError'));
            } finally {
              setCleanupBusy(false);
            }
          }

          async function rebuildDashboard() {
            if (dashboardBusy) return;
            setDashboardBusy(true);
            try {
              const response = await fetch(REBUILD_API, {
                method: 'POST',
                headers: { 'content-type': 'application/json', accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
                body: '{}',
              });
              const payload = await response.json().catch(() => null);
              if (!response.ok || (payload && payload.ok === false)) {
                throw new Error((payload && (payload.message || payload.error)) || t('auditDashboardRebuildError'));
              }
              setViewed(current => (current ? {
                ...current,
                dashboardWarning: '',
                dashboard: current.dashboard && current.dashboard.ok === false
                  ? { ...current.dashboard, ok: true }
                  : current.dashboard,
              } : current));
              setDeleteDashboardWarning('');
                setRun(current => {
                  if (!current) return current;
                  const savedDashboardFailed = current.saved && current.saved.dashboard && current.saved.dashboard.ok === false;
                  const savedDashboardWarning = Boolean(current.saved && current.saved.dashboardWarning);
                  return {
                    ...current,
                    dashboardWarning: '',
                    dashboard: current.dashboard && current.dashboard.ok === false
                      ? { ...current.dashboard, ok: true }
                      : current.dashboard,
                    ...(Array.isArray(current.warnings)
                      ? { warnings: current.warnings.filter(entry => entry !== 'dashboardError' && !(entry && entry.code === 'dashboardError')) }
                      : {}),
                    ...(savedDashboardFailed || savedDashboardWarning
                      ? { saved: { ...current.saved, dashboardWarning: '', ...(savedDashboardFailed ? { dashboard: { ...current.saved.dashboard, ok: true } } : {}) } }
                      : {}),
                  };
                });
              showToast(t('auditDashboardRebuilt'));
            } catch (reason) {
              showToast((reason && reason.message) || t('auditDashboardRebuildError'));
            } finally {
              setDashboardBusy(false);
            }
          }

          const files = filesView && filesView.projectKey === project && Array.isArray(filesView.files)
            ? filesView.files
            : [];
          const limits = (filesView && filesView.limits) || projectLimits
            || { batchChars: 0, maxBatches: 0, maxTotalChars: 0 };
          const selectedPaths = files.filter(file => selected[file.path]).map(file => file.path);
          const coverageUnavailable = Boolean(filesView && (filesView.coverageUnavailable || filesView.trusted === false));
          const activeCoverageFilter = coverageUnavailable ? 'all' : coverageFilter;
          const visibleFiles = filterAuditFiles(files, activeCoverageFilter, query);
          const visiblePathSet = new Set(visibleFiles.map(file => file.path));
          const focusInList = visiblePathSet.has(focusedPath);
          const effectiveFiles = visibleFiles.filter(file => selected[file.path]);
          const effectivePaths = effectiveFiles.map(file => file.path);
          const effectiveChars = effectiveFiles.reduce((sum, file) => sum + (Number(file.chars) || 0), 0);
          const overLimit = limits.maxTotalChars > 0 && effectiveChars > limits.maxTotalChars;
          const contextTooSmall = limits.supported === false;
          const totalFilesChars = files.reduce((sum, file) => sum + (Number(file.chars) || 0), 0);
          const localCoverage = auditCoverageCounts(files);
          const coverage = coverageUnavailable
            ? { total: files.length, audited: null, changed: null, newCount: null, remaining: null }
            : filesView && filesView.coverage && Number.isFinite(filesView.coverage.total)
            ? filesView.coverage
            : localCoverage;
          // Folder buttons operate on what the user currently sees after the
          // search and coverage filters. Hidden files keep their selection.
          const groupMap = new Map();
          visibleFiles.forEach((file) => {
            const dir = file.path.includes('/') ? file.path.split('/')[0] : '.';
            if (!groupMap.has(dir)) groupMap.set(dir, []);
            groupMap.get(dir).push(file);
          });
          const groups = Array.from(groupMap.entries()).map(([dir, groupFiles]) => ({
            dir,
            files: groupFiles,
            allSelected: groupFiles.every(file => Boolean(selected[file.path])),
            someSelected: groupFiles.some(file => Boolean(selected[file.path])),
          }));
          const selectedHidden = selectedPaths.length - effectivePaths.length;
          const canRun = !blocked && hasProject && !running && !loadingProjects && !loadingFiles && modelReady && filesFresh && !launchingAudit
            && files.length > 0 && effectivePaths.length > 0 && !overLimit && !contextTooSmall;

          const currentSignature = () => `${project}\n${effectivePaths.join('\n')}\n${question.trim()}\nmodel:${modelSelectionSignature(modelSettings.selection)}`;

          const noteLimitBlocked = (count, chars) => {
            if (count > 0) setLimitNotice({ count, chars });
            else setLimitNotice(null);
          };

          function toggleFile(path) {
            if (running) return false;
            const already = Boolean(selected[path]);
            if (!already) {
              const file = files.find(item => item.path === path);
              if (!file) return false;
              if (effectiveChars + file.chars > limits.maxTotalChars) {
                showToast(t('auditSelectExceeds'));
                noteLimitBlocked(1, file.chars);
                return false;
              }
            }
            setLimitNotice(null);
            setSelected((prev) => {
              const next = { ...prev };
              if (next[path]) delete next[path];
              else next[path] = true;
              return next;
            });
            markFormChanged();
            return true;
          }

          function toggleGroup(group) {
            if (running) return;
            const dirLabel = group.dir === '.' ? t('auditRootGroup') : group.dir;
            if (group.allSelected) {
              setLimitNotice(null);
              setSelected((prev) => {
                const next = { ...prev };
                group.files.forEach((file) => { delete next[file.path]; });
                return next;
              });
              if (anchor && group.files.some(file => file.path === anchor)) setAnchor('');
              markFormChanged();
              return;
            }
            const limit = limits.maxTotalChars > 0 ? limits.maxTotalChars : Infinity;
            const result = addAllWithinLimit(group.files, selected, effectiveChars, limit);
            if (result.added === 0) {
              showToast(fill(t('auditGroupExceeds'), { dir: dirLabel }));
              const blockedFiles = group.files.filter(file => !selected[file.path]);
              noteLimitBlocked(blockedFiles.length, blockedFiles.reduce((sum, file) => sum + (Number(file.chars) || 0), 0));
              return;
            }
            setSelected(result.next);
            if (result.lastAdded) setAnchor(result.lastAdded);
            markFormChanged();
            if (result.blocked > 0) {
              const blockedFiles = group.files.filter(file => !result.next[file.path]);
              const blockedChars = blockedFiles.reduce((sum, file) => sum + (Number(file.chars) || 0), 0);
              showToast(pluralText('auditGroupPartial', result.blocked, {
                dir: dirLabel,
                added: formatInt(result.added),
                count: formatInt(result.blocked),
                blocked: formatInt(result.blocked),
              }));
              noteLimitBlocked(result.blocked, blockedChars);
            } else {
              setLimitNotice(null);
            }
          }

          function selectAllFiles() {
            if (running) return;
            if (visibleFiles.length === 0) return;
            const limit = limits.maxTotalChars > 0 ? limits.maxTotalChars : Infinity;
            const result = addAllWithinLimit(visibleFiles, selected, effectiveChars, limit);
            setSelected(result.next);
            if (result.lastAdded) setAnchor(result.lastAdded);
            if (result.added > 0) markFormChanged();
            if (result.selectedVisible < visibleFiles.length) {
              const blockedFiles = visibleFiles.filter(file => !result.next[file.path]);
              const blockedChars = blockedFiles.reduce((sum, file) => sum + (Number(file.chars) || 0), 0);
              showToast(fill(t('auditSelectAllPartial'), {
                selected: formatInt(result.selectedVisible),
                total: formatInt(visibleFiles.length),
              }));
              noteLimitBlocked(blockedFiles.length, blockedChars);
            } else {
              setLimitNotice(null);
            }
          }

          function clearSelection() {
            if (running) return;
            setSelected({});
            setAnchor('');
            setLimitNotice(null);
            dismissToast();
            markFormChanged();
          }

          function handleFileClick(event, file) {
            if (running) return;
            if (event.shiftKey && anchor && visiblePathSet.has(anchor)) {
              const limit = limits.maxTotalChars > 0 ? limits.maxTotalChars : Infinity;
              const result = addRangeWithinLimit(visibleFiles, selected, effectiveChars, anchor, file.path, limit);
              if (result.applied) {
                setLimitNotice(result.stoppedAt ? {
                  count: 1,
                  chars: (() => {
                    const stoppedFile = visibleFiles.find(item => item.path === result.stoppedAt);
                    return stoppedFile ? (Number(stoppedFile.chars) || 0) : 0;
                  })(),
                } : null);
                if (result.added > 0) {
                  setSelected(result.next);
                  markFormChanged();
                }
                if (result.stoppedAt) {
                  const stoppedFile = visibleFiles.find(item => item.path === result.stoppedAt);
                  showToast(fill(t('auditRangeStopped'), {
                    path: result.stoppedAt,
                    added: formatInt(result.added),
                  }));
                  noteLimitBlocked(1, stoppedFile ? (Number(stoppedFile.chars) || 0) : 0);
                }
                return;
              }
            }
            if (toggleFile(file.path)) setAnchor(file.path);
          }

          function onChangeProject(event) {
            const next = event.target.value;
            if (running || next === project) return;
            const option = allProjects.find(item => item.key === next);
            if (!option || !option.exists) return;
            auditRuntime.viewSeq += 1;
            setHistoryScope(null);
            setProject(next);
            setLinkNotice('');
            markFormChanged();
          }

          function addCustomProject() {
            if (running) return;
            let value = customPath.trim();
            if (!value) return;
            if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
              value = value.slice(1, -1).trim();
            }
            if (!isAbsoluteFolderInput(value)) {
              showToast(t('auditPathInvalid'));
              return;
            }
            const isRoot = /^[a-zA-Z]:[\\/]$/.test(value) || value === '/';
            if (!isRoot) value = value.replace(/[\\/]+$/, '');
            const existing = allProjects.find(item => item.path && auditPathKey(item.path) === auditPathKey(value));
            if (existing) {
              setCustomPath('');
              if (existing.key !== project) {
                auditRuntime.viewSeq += 1;
                setHistoryScope(null);
                setProject(existing.key);
                setLinkNotice('');
                markFormChanged();
              }
              return;
            }
            const name = auditFolderTitle(value);
            const entry = { name, path: value };
            const nextExtra = extraProjects.filter(item => auditPathKey(item.path) !== auditPathKey(value));
            nextExtra.push(entry);
            const option = { key: `path:${value}`, name, description: value, source: 'path', exists: true, path: value };
            setExtraProjects(nextExtra);
            setCustomPath('');
            auditRuntime.viewSeq += 1;
            setHistoryScope(null);
            setProject(option.key);
            setLinkNotice('');
            markFormChanged();
          }

          function stopAudit() {
            if (auditRuntime.controller) {
              try { auditRuntime.controller.abort(); } catch {}
            }
          }

          async function runAudit() {
            if (running || loadingProjects || loadingFiles || launchingRef.current || !filesFresh || auditRuntime.controller) return;
            const liveRunEntry = auditStore.get('audit.run');
            if (liveRunEntry && liveRunEntry.value && liveRunEntry.value.status === 'running') return;
            if (!selectedOption || !selectedOption.exists) {
              showToast(t('auditNeedProject'));
              return;
            }
            if (!modelReady) {
              showToast(t('modelNotReady'));
              return;
            }
            if (modelSettings.isBusy()) {
              showToast(t('modelNotReady'));
              return;
            }
            const snapshotVisible = filterAuditFiles(files, activeCoverageFilter, query);
            const snapshotSelected = snapshotVisible.filter(file => selected[file.path]);
            const snapshotPaths = snapshotSelected.map(file => file.path);
            const snapshotChars = snapshotSelected.reduce((sum, file) => sum + (Number(file.chars) || 0), 0);
            if (snapshotPaths.length === 0) {
              showToast(t('auditNeedFiles'));
              return;
            }
            if (limits.maxTotalChars > 0 && snapshotChars > limits.maxTotalChars) {
              showToast(t('auditLimitExceeded'));
              return;
            }
            if (contextTooSmall) {
              showToast(t('auditContextTooSmall'));
              return;
            }
            const snapshotQuestion = question.trim();
            const verify = Boolean(verifySevere);
            const modelSelection = modelSettings.selection;
            const launchModel = modelSettings.effective
              && modelSettings.effective.status === 'ready'
              ? modelSettings.effective
              : null;
            // Re-read the live settings right before launch. If DSH defaults
            // or this project's saved preference changed (for example in
            // another tab), the old selection and file limits must not be
            // used and the audit is not sent at all.
            setLaunchNotice('');
            launchingRef.current = true;
            setLaunchingAudit(true);
            try {
              const viewAtStart = auditRuntime.viewSeq;
              const freshPayload = await modelSettings.recheck();
              if (auditRuntime.viewSeq !== viewAtStart) return;
              const freshEffective = modelEffectiveFor(freshPayload, modelSettings.runOnce);
              const freshSelection = modelSelectionFor(freshPayload, modelSettings.runOnce);
              if (!freshPayload || !freshEffective || freshEffective.status !== 'ready'
                || modelSelectionSignature(freshSelection) !== modelSelectionSignature(modelSelection)
                || !sameModelEffective(launchModel, freshEffective)
                || !filesFresh
                || (filesData.model && !sameModelEffective(filesData.model, freshEffective))) {
                setLaunchNotice(t('modelSelectionChanged'));
                showToast(t('modelSelectionChanged'));
                return;
              }
            } finally {
              launchingRef.current = false;
              setLaunchingAudit(false);
            }
            const hiddenRemaining = selectedPaths.filter(path => !snapshotPaths.includes(path));
            const controller = new AbortController();
            auditRuntime.controller = controller;
            const signature = `${project}\n${snapshotPaths.join('\n')}\n${snapshotQuestion}\nverify:${verify ? '1' : '0'}\nmodel:${modelSelectionSignature(modelSelection)}`;
            const body = {
              project: selectedOption.name,
              files: snapshotPaths,
              question: snapshotQuestion,
              verifySevere: verify,
              modelSelection,
            };
            if (selectedOption.source !== 'book') body.projectPath = selectedOption.path;
            const payload = JSON.stringify(body);
            if (new TextEncoder().encode(payload).length > 512 * 1024) {
              showToast(t('auditPayloadTooLarge'));
              auditRuntime.controller = null;
              return;
            }
            auditRuntime.reportSeq += 1;
            auditRuntime.viewSeq += 1;
            setReportLoading('');
            const runId = `${Date.now().toString(36)}-${++auditRuntime.runSeq}`;
            setViewed(null);
            setConfirmDelete('');
            setConfirmBasis(null);
            setLimitNotice(null);
            setIntent(null);
            setRun({
              runId,
              status: 'running',
              report: '',
              error: '',
              progress: { phase: 'preparing', totalBatches: 0 },
              scan: null,
              snapshot: null,
              warnings: [],
              reportPath: '',
              generatedAt: '',
              evidence: null,
              model: launchModel,
              verifySevere: verify,
              signature,
              formRevision: Number(formRevision) || 0,
              sentPaths: snapshotPaths,
              hiddenRemaining,
              projectName: selectedOption.name,
            });
            let streaming = false;
            let auditStarted = false;
            try {
              const response = await fetch(AUDIT_API, {
                method: 'POST',
                headers: { 'content-type': 'application/json', accept: 'text/event-stream', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
                body: payload,
                signal: controller.signal,
              });
              if (!response.ok) {
                let message = '';
                let errorCode = '';
                try {
                  const payload = await response.json();
                  if (payload && typeof payload.message === 'string') message = payload.message;
                  if (payload && typeof payload.error === 'string') errorCode = payload.error;
                } catch {}
                if (errorCode === 'model-selection-changed' || errorCode === 'selection-preference-missing'
                  || errorCode === 'model-unavailable' || errorCode === 'model-settings-unavailable') {
                  modelSettings.reload();
                }
                if (errorCode === 'model-selection-changed') {
                  setLaunchNotice(t('modelSelectionChanged'));
                }
                if (!message) message = (response.status === 401 || response.status === 403)
                  ? t('aiAuthError')
                  : t('auditError');
                throw new Error(message);
              }
              auditStarted = true;
              if (!response.body || typeof response.body.getReader !== 'function') {
                const raw = await response.text();
                if (auditRuntime.controller !== controller) return;
                setRun((prev) => (prev ? { ...prev, status: 'error', report: prev.report || raw, error: t('auditConnectionLost') } : prev));
                return;
              }
              streaming = true;
              const reader = response.body.getReader();
              const decoder = new TextDecoder();
              let buffer = '';
              let finished = false;
              let sawDone = false;
              let streamError = '';
              let savedInfo = null;
              let saveErrorInfo = '';
              let coverageErrorInfo = '';
              let partialInfo = null;
              let doneSnapshot = null;
              let doneScan = null;
              let doneWarnings = [];
              let doneReportPath = '';
              let doneGeneratedAt = '';
              let doneEvidence = null;
              let doneFinalReport = '';
              let doneModel = null;
              let doneDocumentReady;
              let doneDashboard = null;
              while (!finished) {
                const chunk = await reader.read();
                if (chunk.done) break;
                buffer += decoder.decode(chunk.value, { stream: true });
                let boundary = buffer.indexOf('\n\n');
                while (boundary >= 0) {
                  const block = buffer.slice(0, boundary);
                  buffer = buffer.slice(boundary + 2);
                  const dataLine = block.split(/\r?\n/).find(line => line.startsWith('data:'));
                  if (dataLine) {
                    let event;
                    try { event = JSON.parse(dataLine.slice(5).trim()); } catch { event = null; }
                    if (event && event.type === 'progress') {
                      if (auditRuntime.controller !== controller) return;
                      setRun((prev) => (prev && prev.status === 'running' ? {
                        ...prev,
                        progress: event,
                        ...(event.model && typeof event.model === 'object' ? { model: event.model } : {}),
                        ...(event.scan && typeof event.scan === 'object' ? { scan: event.scan } : {}),
                        ...(event.snapshot && typeof event.snapshot === 'object' ? { snapshot: event.snapshot } : {}),
                      } : prev));
                    } else if (event && event.type === 'delta' && typeof event.text === 'string') {
                      if (auditRuntime.controller !== controller) return;
                      setRun((prev) => (prev && prev.status === 'running' ? { ...prev, report: prev.report + event.text } : prev));
                    } else if (event && event.type === 'partial') {
                      partialInfo = {
                        reason: typeof event.reason === 'string' ? event.reason : '',
                        completedBatches: Number(event.completedBatches) || 0,
                        totalBatches: Number(event.totalBatches) || 0,
                        failedBatch: event.failedBatch || null,
                        memos: Array.isArray(event.memos) ? event.memos : [],
                        model: event.model && typeof event.model === 'object' ? event.model : null,
                      };
                      finished = true;
                    } else if (event && event.type === 'error') {
                      streamError = typeof event.message === 'string' && event.message ? event.message : t('auditError');
                      finished = true;
                    } else if (event && event.type === 'done') {
                      sawDone = true;
                      if (event.saved && typeof event.saved === 'object') savedInfo = event.saved;
                      if (typeof event.saveError === 'string' && event.saveError) saveErrorInfo = event.saveError;
                      if (typeof event.coverageError === 'string' && event.coverageError) coverageErrorInfo = event.coverageError;
                      if (event.snapshot && typeof event.snapshot === 'object') doneSnapshot = event.snapshot;
                      if (event.evidence && typeof event.evidence === 'object') doneEvidence = event.evidence;
                      if (typeof event.finalReport === 'string') doneFinalReport = event.finalReport;
                      if (event.scan && typeof event.scan === 'object') doneScan = event.scan;
                      if (Array.isArray(event.warnings)) doneWarnings = event.warnings;
                      if (typeof event.reportPath === 'string' && event.reportPath) doneReportPath = event.reportPath;
                      if (typeof event.generatedAt === 'string' && event.generatedAt) doneGeneratedAt = event.generatedAt;
                      if (typeof event.documentReady === 'boolean') doneDocumentReady = event.documentReady;
                      if (event.dashboard && typeof event.dashboard === 'object') doneDashboard = event.dashboard;
                      if (event.model && typeof event.model === 'object') doneModel = event.model;
                      finished = true;
                    }
                  }
                  boundary = buffer.indexOf('\n\n');
                }
              }
              if (auditRuntime.controller !== controller) return;
              if (streamError) {
                setRun((prev) => (prev ? { ...prev, status: 'error', error: streamError } : prev));
              } else if (partialInfo) {
                setRun((prev) => (prev ? {
                  ...prev,
                  status: 'partial',
                  partial: partialInfo,
                  error: partialInfo.reason,
                  ...(partialInfo.model || prev.model ? { model: partialInfo.model || prev.model } : {}),
                } : prev));
              } else if (controller.signal.aborted) {
                setRun((prev) => (prev ? { ...prev, status: 'stopped', error: t('auditStoppedUnknown') } : prev));
              } else if (!sawDone) {
                setRun((prev) => (prev ? { ...prev, status: 'error', error: t('auditConnectionLost') } : prev));
              } else {
                setRun((prev) => (prev ? {
                  ...prev,
                  status: 'done',
                  ...(doneModel || prev.model ? { model: doneModel || prev.model } : {}),
                  ...(savedInfo ? { saved: savedInfo } : {}),
                  ...(saveErrorInfo ? { saveError: saveErrorInfo } : {}),
                  ...(coverageErrorInfo ? { coverageError: coverageErrorInfo } : {}),
                  ...(doneSnapshot || (savedInfo && savedInfo.snapshot) ? { snapshot: doneSnapshot || savedInfo.snapshot } : {}),
                  ...(doneScan ? { scan: doneScan } : {}),
                  ...(doneWarnings.length ? { warnings: doneWarnings } : {}),
                  ...(doneDashboard ? { dashboard: doneDashboard } : {}),
                  ...(doneReportPath || (savedInfo && savedInfo.reportPath) ? { reportPath: doneReportPath || savedInfo.reportPath } : {}),
                  ...(doneGeneratedAt || (doneSnapshot && doneSnapshot.generatedAt) ? { generatedAt: doneGeneratedAt || doneSnapshot.generatedAt } : {}),
                  ...(doneFinalReport ? { report: doneFinalReport } : {}),
                  ...(doneEvidence ? { evidence: doneEvidence } : {}),
                  ...(typeof doneDocumentReady === 'boolean' ? { documentReady: doneDocumentReady } : {}),
                } : prev));
                if (savedInfo || doneReportPath) {
                  loadHistory(false);
                }
                if (savedInfo) {
                  const sent = new Set(snapshotPaths);
                  setSelected(prev => {
                    const next = {};
                    Object.keys(prev).forEach(path => {
                      if (prev[path] && !sent.has(path)) next[path] = true;
                    });
                    return next;
                  });
                  setAnchor(anchorPath => (anchorPath && sent.has(anchorPath) ? '' : anchorPath));
                  loadFilesOption(selectedOption, { keepView: true });
                  if (coverageErrorInfo) {
                    setCoverageWarning(coverageErrorInfo);
                    showToast(coverageErrorInfo);
                  } else if (hiddenRemaining.length > 0) {
                    showToast(fill(t('auditSuccessRemaining'), { count: formatInt(hiddenRemaining.length) }));
                  }
                }
              }
            } catch (reason) {
              if (auditRuntime.controller !== controller) return;
              const aborted = controller.signal.aborted;
              setRun((prev) => (prev ? {
                ...prev,
                status: aborted ? 'stopped' : 'error',
                error: aborted
                  ? t('auditStoppedUnknown')
                  : (streaming ? t('auditConnectionLost') : ((reason && reason.message) || t('auditError'))),
              } : prev));
            } finally {
              if (auditRuntime.controller === controller) {
                auditRuntime.controller = null;
              }
              // A one-time selection is valid until this audit finishes,
              // including audits that fail or stop before the client renders
              // the running state. Clearing it here avoids leaving a stale
              // "only for this check" choice behind.
              if (auditStarted && modelSelection.mode === 'once') {
                modelSettings.setRunOnce(null);
              }
            }
          }

          async function copyReport(textOverride, toastText) {
            const text = (typeof textOverride === 'string' && textOverride)
              ? textOverride
              : (run && run.report ? officialAuditExport(run.report) : '');
            if (!text) return;
            try {
              await navigator.clipboard.writeText(text);
              showToast(toastText || t('auditCopied'));
            } catch {
              showToast(t('copyFailedShort'));
            }
          }

          function progressText(progress) {
            if (!progress) return t('auditRunning');
            if (progress.phase === 'preparing') {
              return fill(t('auditPreparing'), {
                batches: progress.totalBatches === undefined || progress.totalBatches === null
                  ? '—'
                  : formatInt(progress.totalBatches),
              });
            }
            if (progress.phase === 'batch') {
              const head = fill(t('auditBatch'), { index: formatInt(progress.index), total: formatInt(progress.total) });
              if (!Array.isArray(progress.files) || progress.files.length === 0) return head;
              const shown = progress.files.slice(0, 3).join(', ') + (progress.files.length > 3 ? ' …' : '');
              return `${head} · ${fill(t('auditFilesInBatch'), { files: shown })}`;
            }
            if (progress.phase === 'retry') {
              return fill(t('auditRetry'), {
                index: formatInt(progress.index),
                total: formatInt(progress.total),
                attempt: formatInt(progress.attempt),
                maxAttempts: formatInt(progress.maxAttempts),
              });
            }
            if (progress.phase === 'report') {
              return progress.single ? t('auditReportSingle') : t('auditReportPhase');
            }
            if (progress.phase === 'verify') {
              if (progress.stage === 'links') return t('auditVerifyLinks');
              if (progress.stage === 'review') {
                return fill(t('auditVerifyReview'), {
                  group: formatInt(progress.group || progress.index || 1),
                  groups: formatInt(progress.groups || progress.total || 1),
                });
              }
              if (progress.stage === 'done') return t('auditVerifyDone');
              return t('auditVerifyLinks');
            }
            return t('auditRunning');
          }

          const chatButton = () => (chatAvailable
            ? h('button', { type: 'button', className: 'cm-btn', onClick: openChat },
                h(Icon, { name: 'chat', size: 13 }), t('chatFallback'))
            : null);

          const renderHistory = () => {
            const items = historyItems;
            return h('div', { className: 'cm-audit-history', id: 'cm-audit-history', tabIndex: -1 },
              h('div', { className: 'cm-audit-history-head' },
                h('div', null,
                  h('span', { className: 'cm-audit-label' }, fill(t('historyScopeLabel'), { project: showAll ? t('historyAll') : projectName(scope, t) })),
                  h('p', { className: 'cm-audit-sub' }, t('auditHistoryHint'))
                ),
                h('button', {
                  type: 'button',
                  className: 'cm-btn',
                  disabled: historyLoading,
                  onClick: () => loadHistory(false),
                  title: t('refresh'),
                  'aria-label': t('refresh'),
                }, h(Icon, { name: 'refresh', size: 13 })),
                (hasProject || scope) && history?.length ? h('button', {
                  type: 'button', className: 'cm-mini-btn cm-history-scope',
                  disabled: Boolean(deleting),
                  onClick: () => setHistoryScope(showAll ? null : ''),
                }, showAll ? t('historyCurrent') : t('historyAll')) : null
              ),
              uncertainScope ? h('p', { className: 'cm-note cm-audit-warn' },
                fill(t('nameCollision'), { project: scope })) : null,
              historyError ? h('p', { className: 'cm-note cm-audit-warn', role: 'alert' }, historyError) : null,
              linkNotice ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' }, linkNotice) : null,
              items.length === 0
                ? h('p', { className: 'cm-audit-sub' },
                    historyLoading ? t('auditHistoryLoading') : uncertainScope ? null
                    : t(history?.length && !showAll ? 'historyNoMatches' : 'auditHistoryEmpty'))
                : h('div', { className: 'cm-audit-history-list' },
                    items.map((item) => {
                      const isSelected = Boolean(viewed && viewed.reportPath === item.reportPath);
                      const hasMentor = item.mentor !== null && item.mentor !== undefined;
                      if (confirmDelete === item.reportPath) {
                        const basis = confirmBasis && confirmBasis.reportPath === item.reportPath
                          ? confirmBasis
                          : item;
                        const basisHasMentor = basis.mentor !== null && basis.mentor !== undefined;
                        const basisStatus = String(basis.linkStatus || '').toLowerCase();
                        const confirmText = basisStatus === 'conflict'
                          ? t('auditConfirmConflict')
                          : basisStatus === 'ambiguous'
                            ? t('auditConfirmAmbiguous')
                            : basisStatus === 'none'
                              ? t('auditConfirmUnlinked')
                              : basisHasMentor
                                ? fill(t('auditConfirmWithScore'), { score: formatScore(basis.mentor) })
                                : t('auditConfirmNoScore');
                        return h('div', { key: item.reportPath, className: 'cm-audit-history-row is-confirming' },
                          h('div', { className: 'cm-audit-history-confirm-main' },
                            h('span', { className: 'cm-audit-history-confirm-title' },
                              basis.title || basis.topic || basis.project),
                            h('span', { className: 'cm-audit-history-confirm-meta' },
                              `${projectName(basis.project, t)} · ${formatDateTime(basis.ts || basis.date)}` +
                              (basisHasMentor ? ` · ${formatScore(basis.mentor)}/10` : ` · ${t('auditHistoryNoScore')}`)),
                            h('span', { className: 'cm-audit-history-confirm-text', role: 'alert' }, confirmText)
                          ),
                          h('span', { className: 'cm-audit-history-confirm-actions' },
                            h('button', {
                              type: 'button',
                              className: 'cm-btn cm-btn-danger',
                              ref: confirmYesRef,
                              disabled: blocked || deleting === item.reportPath,
                              onClick: () => removeAudit(item),
                            }, deleting === item.reportPath ? '…' : t('auditHistoryDeleteYes')),
                            h('button', {
                              type: 'button',
                              className: 'cm-btn',
                              disabled: blocked || deleting === item.reportPath,
                              onClick: () => cancelDeleteConfirm(item.reportPath),
                            }, t('auditHistoryDeleteNo'))
                          )
                        );
                      }
                      const busy = running || deleting === item.reportPath || reportLoading === item.reportPath;
                      const linkStatus = String(item.linkStatus || '').toLowerCase();
                      const linkLabel = linkStatus === 'conflict'
                        ? t('auditLinkConflictShort')
                        : linkStatus === 'ambiguous'
                          ? t('auditLinkAmbiguousShort')
                          : linkStatus === 'none' ? t('auditLinkNone') : '';
                      const sourceLabel = hasMentor ? ratingSourceText(item.ratingSource) : '';
                      const compactMeta = [
                        item.executor && item.executor !== 'unknown' ? executorText(item.executor) : '',
                        modelRecordLine(item),
                        sourceLabel,
                        item.selfScore !== null && item.selfScore !== undefined && item.ratingSource !== 'self'
                          ? `${t('ratingSourceSelf')} ${formatScore(item.selfScore)}`
                          : '',
                      ].filter(Boolean).join(' · ');
                      return h('div', {
                        key: item.reportPath,
                        className: cx('cm-audit-history-row', isSelected && 'is-selected'),
                      },
                        h('button', {
                          type: 'button',
                          className: 'cm-audit-history-open',
                          disabled: busy,
                          onClick: () => openAudit(item),
                          title: t('auditHistoryHint'),
                        },
                          h('span', { className: 'cm-audit-history-main' },
                            h('span', { className: 'cm-audit-history-title' },
                              item.title || item.topic || item.project),
                            h('span', { className: 'cm-audit-history-meta' },
                              `${projectName(item.project, t)} · ${formatDateTime(item.ts || item.date)}` +
                              (reportLoading === item.reportPath ? ' · …' : '')),
                            compactMeta
                              ? h('span', { className: 'cm-audit-history-meta cm-audit-history-source' }, compactMeta)
                              : null,
                            linkLabel
                              ? h('span', {
                                  className: `cm-audit-link is-${linkStatus}`,
                                  title: linkReasonKey(linkStatus, item.linkReason) ? t(linkReasonKey(linkStatus, item.linkReason)) : linkLabel,
                                }, linkLabel)
                              : null
                          ),
                          h('span', {
                            className: cx('cm-audit-history-score', !hasMentor && 'is-empty'),
                          }, hasMentor ? `${formatScore(item.mentor)}/10` : t('auditHistoryNoScore'))
                        ),
                        h('button', {
                          type: 'button',
                          className: 'cm-btn cm-audit-history-delete',
                          ref: (node) => {
                            if (node) deleteButtonsRef.current.set(item.reportPath, node);
                            else deleteButtonsRef.current.delete(item.reportPath);
                          },
                          disabled: blocked || Boolean(deleting) || running,
                          onClick: () => openDeleteConfirm(item),
                          title: t('auditHistoryDelete'),
                          'aria-label': `${t('auditHistoryDelete')}: ${item.title || item.project}`,
                        }, h(Icon, { name: 'trash', size: 13 }))
                      );
                    })
                  )
            );
          };

          const renderScanNotes = (data) => {
            if (!data || typeof data !== 'object') return null;
            const out = [];
            if (Array.isArray(data.depthLimitDirs) && data.depthLimitDirs.length > 0) {
              const rawLimit = data.depthLimit;
              const limitText = typeof rawLimit === 'number' && Number.isFinite(rawLimit)
                ? formatInt(rawLimit)
                : (rawLimit === undefined || rawLimit === null || rawLimit === '' ? '—' : String(rawLimit));
              const dirs = data.depthLimitDirs.slice(0, 8).join(', ')
                + (data.depthLimitDirs.length > 8 ? '…' : '');
              out.push(h('p', { key: 'depth', className: 'cm-note cm-audit-skipped' },
                fill(t('auditDepthLimited'), { limit: limitText, dirs })));
            }
            if (Array.isArray(data.readErrors) && data.readErrors.length > 0) {
              const paths = data.readErrors.map((entry) => {
                if (typeof entry === 'string') return entry;
                if (entry && typeof entry === 'object') return entry.path || entry.file || entry.name || '';
                return '';
              }).filter(Boolean);
              out.push(h('p', { key: 'read', className: 'cm-note cm-audit-skipped' },
                fill(t('auditReadErrors'), {
                  count: formatInt(paths.length || data.readErrors.length),
                  paths: paths.slice(0, 8).join(', ') + (paths.length > 8 ? '…' : ''),
                })));
            }
            const unreadableFiles = Array.isArray(data.skippedUnreadableFiles)
              ? data.skippedUnreadableFiles.filter(Boolean).map(String)
              : [];
            if (unreadableFiles.length > 0) {
              out.push(h('p', { key: 'unreadable-files', className: 'cm-note cm-audit-skipped' },
                fill(t('auditSkippedUnreadable'), {
                  count: formatInt(unreadableFiles.length),
                  paths: unreadableFiles.slice(0, 8).join(', ') + (unreadableFiles.length > 8 ? '…' : ''),
                })));
            } else if (Number(data.skippedUnreadable) > 0) {
              out.push(h('p', { key: 'unreadable-count', className: 'cm-note cm-audit-skipped' },
                fill(t('auditSkippedUnreadableCount'), { count: formatInt(Number(data.skippedUnreadable)) })));
            }
            if (Number(data.skippedLarge) > 0) {
              out.push(h('p', { key: 'large', className: 'cm-note cm-audit-skipped' },
                fill(t('auditSkippedLarge'), { count: formatInt(Number(data.skippedLarge)) })));
            }
            if (Number(data.skippedBinary) > 0) {
              out.push(h('p', { key: 'binary', className: 'cm-note cm-audit-skipped' },
                fill(t('auditSkippedBinary'), { count: formatInt(Number(data.skippedBinary)) })));
            }
            if (Number(data.skippedEmpty) > 0) {
              out.push(h('p', { key: 'empty', className: 'cm-note cm-audit-skipped' },
                fill(t('auditSkippedEmpty'), { count: formatInt(Number(data.skippedEmpty)) })));
            }
            if (Array.isArray(data.skippedDirs) && data.skippedDirs.length > 0) {
              out.push(h('p', { key: 'dirs', className: 'cm-note cm-audit-skipped' },
                fill(t('auditSkippedDirs'), {
                  dirs: data.skippedDirs.slice(0, 8).join(', ')
                    + (data.skippedDirs.length > 8 ? '…' : ''),
                })));
            }
            if (data.truncated) {
              out.push(h('p', { key: 'truncated', className: 'cm-note cm-audit-skipped' }, t('auditTruncated')));
              if (Number(data.fileLimit) > 0 || Number(data.charLimit) > 0) {
                out.push(h('p', { key: 'truncated-limit', className: 'cm-note cm-audit-skipped' },
                  fill(t('auditScanLimit'), {
                    files: formatInt(Number(data.fileLimit) || 0),
                    chars: formatInt(Number(data.charLimit) || 0),
                  })));
              }
            }
            if (data.coverageCorrupt && !data.coverageRecovered) {
              out.push(h('p', { key: 'corrupt', className: 'cm-note cm-audit-warn' }, t('auditCoverageCorrupt')));
            }
            if (data.coverageRecovered) {
              out.push(h('p', { key: 'recovered', className: 'cm-note cm-audit-skipped' }, t('auditCoverageRecovered')));
            }
            if (!out.length) return null;
            if (data.depthLimitDirs?.length || data.coverageCorrupt || data.truncated || data.readErrors?.length || data.skippedUnreadable) {
              return h(React.Fragment, null, out);
            }
            return h('details', { className: 'cm-scan-details' },
              h('summary', null, fill(t('scanDetails'), { count: formatInt(out.length) })), out);
          };

          const renderSetup = () => {
            const coverageReasonText = () => {
              const reason = String((filesView && filesView.coverageReason) || '');
              if (/conflict|blocked|dispute/i.test(reason)) return t('auditCoverageUnavailableConflict');
              if (/unread|invalid|corrupt|parse|failed|error/i.test(reason)) return t('auditCoverageUnavailableRead');
              return t('auditCoverageUnavailable');
            };
            const coverageUnavailableBlock = filesView && coverageUnavailable
              ? h('div', { className: 'cm-audit-warning', role: 'alert' },
                  h('span', null, coverageReasonText()),
                  h('button', {
                    type: 'button',
                    className: 'cm-mini-btn',
                    disabled: running || loadingFiles,
                    onClick: refreshCoverage,
                  }, t('auditCoverageRefresh')))
              : null;
            let body = null;
            if (allProjects.length === 0 && (loadingProjects || (projects === null && !projectsError))) {
              body = h('div', { className: 'cm-audit-empty', role: 'status' },
                h('span', { className: 'cm-spinner', 'aria-hidden': 'true' }),
                ' ', t('auditProjectsLoading')
              );
            } else if (allProjects.length === 0 && projectsError) {
              body = h('div', { className: 'cm-audit-empty', role: 'alert' },
                h('p', { className: 'cm-audit-warn' }, projectsError),
                h('button', {
                  type: 'button',
                  className: 'cm-btn cm-btn-primary',
                  onClick: () => { if (!running) loadProjects(project); },
                  disabled: running,
                }, h(Icon, { name: 'refresh', size: 14 }), t('retry'))
              );
            } else {
              const list = allProjects;
              const anyExisting = list.some(item => item.exists);
              body = h(React.Fragment, null,
                h('div', { className: 'cm-audit-top' },
                  h('label', { className: 'cm-audit-field' },
                    h('span', { className: 'cm-audit-label' }, t('auditProject')),
                    h('select', {
                      className: 'cm-select',
                      value: project,
                      disabled: running || loadingProjects || loadingFiles,
                      'aria-label': t('auditProject'),
                      onChange: onChangeProject,
                    },
                      h('option', { value: '', disabled: true }, t('auditProject')),
                      list.map(item => h('option', {
                        key: item.key,
                        value: item.key,
                        disabled: !item.exists,
                        title: item.path || '',
                      }, item.exists
                        ? (ambiguousName(item.name) && item.path ? item.path : projectName(item.name, t))
                        : fill(t('auditProjectMissing'), {
                            name: item.source === 'book' ? projectName(item.name, t) : item.name,
                          })))
                    )
                  ),
                  h('button', {
                    type: 'button',
                    className: 'cm-icon-btn',
                    onClick: () => {
                      if (running || loadingProjects || loadingFiles) return;
                      loadProjects(project);
                    },
                    disabled: running || loadingProjects || loadingFiles,
                    title: t('refresh'),
                    'aria-label': t('refresh'),
                  }, h(Icon, {
                    name: 'refresh',
                    size: 16,
                    className: loadingProjects || loadingFiles ? 'cm-spin' : undefined,
                  }))
                ),
                h('div', { className: 'cm-audit-field cm-audit-custom' },
                  h('span', { className: 'cm-audit-label' }, t('auditPathLabel')),
                  h('div', { className: 'cm-audit-path-row' },
                    h('input', {
                      type: 'text',
                      className: 'cm-input',
                      value: customPath,
                      disabled: running,
                      placeholder: t('auditPathPlaceholder'),
                      'aria-label': t('auditPathLabel'),
                      onChange: event => setCustomPath(event.target.value),
                      onKeyDown: event => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          addCustomProject();
                        }
                      },
                    }),
                    h('button', {
                      type: 'button',
                      className: 'cm-btn',
                      disabled: running || !customPath.trim(),
                      onClick: addCustomProject,
                    }, h(Icon, { name: 'folder', size: 13 }), t('auditAddPath'))
                  )
                ),
                projectsError ? h('p', { className: 'cm-audit-warn' }, projectsError) : null,
                list.length === 0 || !anyExisting
                  ? h('p', { className: 'cm-note' }, t('auditNoProjects'))
                  : null,
                !hasProject ? null : h(React.Fragment, null,
                  h(ModelSettingsPanel, { settings: projectModelSettings, disabled: running || launchingAudit || loadingFiles, scopeKind: 'project' }),
                  launchNotice
                    ? h('p', { className: 'cm-note cm-audit-warn', role: 'alert' }, launchNotice)
                    : null,
                  h('div', { className: 'cm-audit-field' },
                    h('span', { className: 'cm-audit-label' }, t('auditQuestion')),
                    h('textarea', {
                      className: 'cm-audit-question',
                      value: question,
                      rows: 2,
                      maxLength: 2000,
                      disabled: running,
                      placeholder: t('auditQuestionPlaceholder'),
                      'aria-label': t('auditQuestion'),
                      onChange: event => {
                        setQuestion(event.target.value);
                        markFormChanged();
                      },
                    })
                  ),
                  h('div', { className: 'cm-audit-field cm-audit-verify' },
                    h('label', { className: 'cm-audit-check', htmlFor: 'cm-audit-verify-severe' },
                      h('input', {
                        id: 'cm-audit-verify-severe',
                        type: 'checkbox',
                        checked: Boolean(verifySevere),
                        disabled: running,
                        onChange: event => {
                          setVerifySevere(Boolean(event.target.checked));
                          markFormChanged();
                        },
                      }),
                      h('span', null, t('auditVerifyLabel'))
                    ),
                    h('p', { className: 'cm-audit-sub' }, t('auditVerifyCost')),
                    h('p', { className: 'cm-audit-sub' }, t('auditVerifyHint'))
                  ),
                  h('div', { className: 'cm-audit-files' },
                    h('div', { className: 'cm-audit-files-head' },
                      h('div', null,
                        h('div', { className: 'cm-audit-label' }, t('auditFilesTitle')),
                        h('p', { className: 'cm-audit-sub' }, t('auditFilesHint'))
                      ),
                      h('div', { className: 'cm-audit-files-actions' },
                        h('button', {
                          type: 'button',
                          className: 'cm-mini-btn',
                          disabled: running || loadingFiles || loadingProjects || visibleFiles.length === 0,
                          title: t('auditSelectAllHint'),
                          onClick: selectAllFiles,
                        }, t('auditSelectAll')),
                        h('button', {
                          type: 'button',
                          className: 'cm-mini-btn',
                          disabled: running || loadingFiles || loadingProjects || selectedPaths.length === 0,
                          onClick: clearSelection,
                        }, t('auditClearSelection'))
                      )
                    ),
                    loadingFiles
                      ? h('div', { className: 'cm-audit-empty', role: 'status' },
                          h('span', { className: 'cm-spinner', 'aria-hidden': 'true' }),
                          ' ', t('auditFilesLoading')
                        )
                      : filesError
                        ? h('div', { className: 'cm-audit-empty', role: 'alert' },
                            h('p', { className: 'cm-audit-warn' }, filesError),
                            h('button', {
                              type: 'button',
                              className: 'cm-mini-btn',
                              onClick: () => { if (!running && selectedOption) loadFilesOption(selectedOption); },
                              disabled: running || !selectedOption || !selectedOption.exists,
                            }, t('retry'))
                          )
                        : !filesView
                          ? null
                          : files.length === 0
                            ? h(React.Fragment, null,
                                renderScanNotes(filesView),
                                coverageUnavailableBlock,
                                h('div', { className: 'cm-audit-empty' }, t('auditFilesEmpty')))
                            : h(React.Fragment, null,
                                selectedHidden > 0
                                  ? h('p', { className: 'cm-note cm-audit-hidden' },
                                      fill(t('auditHiddenSelected'), { count: formatInt(selectedHidden) }))
                                  : null,
                                limitNotice && limitNotice.count > 0
                                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' },
                                      pluralText('auditLimitBlocked', limitNotice.count, {
                                        count: formatInt(limitNotice.count),
                                        chars: formatInt(limitNotice.chars),
                                      }))
                                  : null,
                                overLimit ? h('p', { className: 'cm-note cm-audit-warn' }, t('auditLimitExceeded')) : null,
                                contextTooSmall ? h('p', { className: 'cm-note cm-audit-warn' }, t('auditContextTooSmall')) : null,
                                renderScanNotes(filesView),
                                h('div', { className: 'cm-audit-coverage' },
                                  coverageUnavailable
                                    ? coverageUnavailableBlock
                                    : h(React.Fragment, null,
                                        h('div', { className: 'cm-audit-coverage-line' },
                                          h('span', null, fill(t('auditCoverageSummary'), {
                                            audited: formatInt(coverage.audited),
                                            total: formatInt(coverage.total),
                                            remaining: formatInt(coverage.remaining),
                                          })),
                                          coverage.changed > 0
                                            ? h('span', { className: 'cm-audit-coverage-changed' },
                                                fill(t('auditCoverageChanged'), { count: formatInt(coverage.changed) }))
                                            : null
                                        ))
                                ),
                                coverageWarning
                                  ? h('div', { className: 'cm-audit-warning', role: 'alert' },
                                      h('span', null, coverageWarning),
                                      h('button', {
                                        type: 'button',
                                        className: 'cm-mini-btn',
                                        disabled: running || loadingFiles,
                                        onClick: refreshCoverage,
                                      }, t('retry'))
                                    )
                                  : null,
                                h('div', { className: 'cm-audit-groups' },
                                  groups.map((group) => {
                                    const groupText = fill(t('auditGroupCount'), {
                                      dir: group.dir === '.' ? t('auditRootGroup') : group.dir,
                                      selected: formatInt(group.files.filter(file => selected[file.path]).length),
                                      total: formatInt(group.files.length),
                                    });
                                    const stateText = group.allSelected
                                      ? t('auditGroupStateAll')
                                      : group.someSelected ? t('auditGroupStatePartial') : t('auditGroupStateNone');
                                    return h('button', {
                                      key: group.dir,
                                      type: 'button',
                                      title: group.dir,
                                      className: cx(
                                        'cm-audit-group',
                                        group.allSelected && 'is-active',
                                        !group.allSelected && group.someSelected && 'is-partial'
                                      ),
                                      'aria-pressed': group.allSelected,
                                      'aria-label': `${groupText} · ${stateText}`,
                                      'data-state': group.allSelected ? 'all' : group.someSelected ? 'partial' : 'none',
                                      disabled: running,
                                      onClick: () => toggleGroup(group),
                                    }, groupText);
                                  })
                                ),
                                h('input', {
                                  type: 'search',
                                  className: 'cm-audit-search',
                                  value: query,
                                  disabled: running,
                                  placeholder: t('auditFilesSearch'),
                                  'aria-label': t('auditFilesSearch'),
                                  onChange: event => {
                                    setQuery(event.target.value);
                                    setLimitNotice(null);
                                    markFormChanged();
                                  },
                                }),
                                h('div', { className: 'cm-audit-filters', role: 'group', 'aria-label': t('auditFilesTitle') },
                                  [
                                    ['all', 'auditFilterAll', coverage.total],
                                    ['remaining', 'auditFilterRemaining', coverage.remaining],
                                    ['changed', 'auditFilterChanged', coverage.changed],
                                    ['audited', 'auditFilterAudited', coverage.audited],
                                  ].map(([key, labelKey, count]) => h('button', {
                                    key,
                                    type: 'button',
                                    className: cx('cm-audit-filter', activeCoverageFilter === key && 'is-active'),
                                    'aria-pressed': activeCoverageFilter === key,
                                    disabled: running || (coverageUnavailable && key !== 'all'),
                                    onClick: () => {
                                      setCoverageFilter(key);
                                      setLimitNotice(null);
                                      markFormChanged();
                                    },
                                  }, fill(t(labelKey), {
                                    count: coverageUnavailable && key !== 'all' ? '—' : formatInt(count),
                                  })))
                                ),
                                h('p', { className: 'cm-audit-sub cm-audit-select-hint' }, t('auditSelectHint')),
                                visibleFiles.length === 0
                                  ? h('div', { className: 'cm-audit-empty' }, t('auditFilesNothingFound'))
                                  : h(React.Fragment, null,
                                      h('div', { className: 'cm-audit-file-head' },
                                        h('span', null, t('auditColFile')),
                                        h('span', null, t('auditColSize'))
                                      ),
                                      h('div', { className: 'cm-audit-file-list' },
                                        visibleFiles.map((file, fileIndex) => {
                                          const fileSelected = Boolean(selected[file.path]);
                                          const fileStatus = coverageUnavailable ? 'unknown' : auditStatusOf(file);
                                          const statusLabel = t(fileStatus === 'unknown'
                                            ? 'auditStatusUnknown'
                                            : fileStatus === 'audited'
                                            ? 'auditStatusAudited'
                                            : fileStatus === 'changed' ? 'auditStatusChanged' : 'auditStatusNew');
                                          const statusTitle = file.auditedAt
                                            ? fill(t('auditFileAuditedAt'), { date: formatDateTime(file.auditedAt) })
                                            : undefined;
                                          const verifiedLabel = fileStatus === 'audited'
                                            ? (file.verifiedBy === 'content'
                                                ? t('auditVerifiedByContent')
                                                : file.verifiedBy === 'date' ? t('auditVerifiedByDate') : '')
                                            : '';
                                          return h('div', {
                                            key: file.path,
                                            role: 'checkbox',
                                            tabIndex: running ? -1 : ((focusInList ? focusedPath === file.path : fileIndex === 0) ? 0 : -1),
                                            'data-path': file.path,
                                            'aria-checked': fileSelected,
                                            'aria-label': fill(t('auditSelectFile'), { path: file.path }),
                                            className: cx('cm-audit-file', fileSelected && 'is-selected', running && 'cm-audit-file-disabled'),
                                            onClick: event => handleFileClick(event, file),
                                            onFocus: () => setFocusedPath(file.path),
                                            onKeyDown: (event) => {
                                              if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
                                                event.preventDefault();
                                                const list = event.currentTarget.parentElement;
                                                if (!list) return;
                                                const rows = Array.from(list.querySelectorAll('.cm-audit-file'));
                                                const index = rows.indexOf(event.currentTarget);
                                                const nextIndex = event.key === 'Home'
                                                  ? 0
                                                  : event.key === 'End'
                                                    ? rows.length - 1
                                                    : Math.max(0, Math.min(rows.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)));
                                                const nextRow = rows[nextIndex];
                                                if (nextRow) {
                                                  const nextPath = nextRow.getAttribute('data-path') || '';
                                                  setFocusedPath(nextPath);
                                                  nextRow.focus();
                                                }
                                                return;
                                              }
                                              if (event.key !== ' ' && event.key !== 'Enter') return;
                                              event.preventDefault();
                                              if (running) return;
                                              if (toggleFile(file.path)) setAnchor(file.path);
                                            },
                                          },
                                            h('input', {
                                              type: 'checkbox',
                                              checked: fileSelected,
                                              disabled: running,
                                              readOnly: true,
                                              tabIndex: -1,
                                              'aria-hidden': 'true',
                                              style: { pointerEvents: 'none' },
                                            }),
                                            h('span', {
                                              className: 'cm-audit-file-path',
                                              title: file.path,
                                            }, file.path),
                                            h('span', {
                                              className: cx('cm-audit-file-status', `is-${fileStatus}`),
                                              title: statusTitle,
                                            }, statusLabel),
                                            verifiedLabel
                                              ? h('span', { className: 'cm-audit-file-method', title: statusTitle }, verifiedLabel)
                                              : null,
                                            h('span', { className: 'cm-audit-file-meta' },
                                              fill(t('auditFileMeta'), {
                                                lines: formatInt(file.lines),
                                                chars: formatInt(file.chars),
                                              })
                                            )
                                          );
                                        })
                                      )
                                    ),
                                null
                              )
                  ),
                  files.length > 0 && h('div', { className: 'cm-audit-summary' },
                    h('span', { className: overLimit ? 'cm-audit-warn' : '' },
                      fill(t('auditSelected'), {
                        selected: formatInt(effectivePaths.length),
                        total: formatInt(visibleFiles.length),
                        chars: formatInt(effectiveChars),
                        limit: formatInt(limits.maxTotalChars),
                      })
                    ),
                    h('span', { title: t('auditCharsNote') }, fill(t('auditLimit'), {
                      chars: formatInt(limits.maxTotalChars),
                      batches: formatInt(limits.maxBatches),
                    }))
                  ),
                  h('div', { className: 'cm-audit-actions' },
                    running
                      ? h('button', {
                          type: 'button',
                          className: 'cm-btn',
                          onClick: stopAudit,
                        }, h(Icon, { name: 'stop', size: 13 }), t('stop'))
                      : h('button', {
                          type: 'button',
                          className: 'cm-btn cm-btn-primary',
                          disabled: !canRun,
                          onClick: runAudit,
                        }, h(Icon, { name: 'spark', size: 14 }), t('auditRun')),
                    chatButton()
                  ),
                ),
                h('p', { className: 'cm-note' }, t('auditDisclaimer'))
              );
            }
            const renderOperationWarnings = () => {
              const items = [];
              if (recovery) items.push(h('p', { key: 'recovery', role: 'alert', className: 'cm-audit-warning' },
                t(recoveryMessage(recovery))));
              if (deleteDashboardWarning) {
                items.push(h('div', {
                  key: 'delete-dashboard-warning',
                  className: 'cm-audit-warning',
                  role: 'alert',
                },
                  h('span', null, deleteDashboardWarning),
                  h('button', {
                    type: 'button',
                    className: 'cm-mini-btn',
                    disabled: blocked || dashboardBusy || workBusy,
                    onClick: rebuildDashboard,
                  }, t('auditRebuildDashboard'))
                ));
              }
              if (cleanupWarning) {
                items.push(h('div', {
                  key: 'delete-cleanup-warning',
                  className: 'cm-audit-warning',
                  role: 'alert',
                },
                  h('span', null, cleanupWarning),
                  h('button', {
                    type: 'button',
                    className: 'cm-mini-btn',
                    disabled: blocked || cleanupBusy || running,
                    onClick: retryCleanup,
                  }, t('auditRetryCleanup'))
                ));
              }
              return items.length > 0 ? h(React.Fragment, null, items) : null;
            };
            return h('section', { className: 'cm-card cm-editor-card', tabIndex: -1 },
              h('div', { className: 'cm-result-head' },
                h('div', null,
                  h('h2', { className: 'cm-h2' }, [t('auditTitle'), projectLabel].filter(Boolean).join(' · ')),
                  h('p', { className: 'cm-sub cm-audit-scan-note' }, t('auditScanExplanation'))
                ),
                viewed || (run && run.status !== 'running')
                  ? h('button', {
                      type: 'button',
                      className: 'cm-mini-btn cm-audit-goto',
                      onClick: scrollToResult,
                    }, t('auditGoToReport'))
                  : null
              ),
              h('div', { className: 'cm-result-body' },
                h('div', { className: 'cm-audit-form' }, renderOperationWarnings(), body),
                renderHistory()
              )
            );
          };

          const readingToggle = () => h('button', {
            ref: readerRef, type: 'button', className: 'cm-mini-btn cm-reading-toggle',
            'aria-pressed': isReading,
            onClick: () => {
              setReading(!isReading);
              requestAnimationFrame(() => {
                const node = isReading ? rootRef.current?.querySelector('.cm-editor-card') : readerRef.current;
                if (node) {
                  (isReading ? node : node.closest('.cm-result'))?.scrollIntoView({ block: 'start' });
                  node.focus({ preventScroll: true });
                }
              });
            },
          }, t(isReading ? 'closeReading' : 'expandReading'));

          const projectWarning = name => ambiguousName(name)
            ? h('p', { className: 'cm-project-warning', role: 'status' }, fill(t('nameCollision'), { project: name }))
            : hasProject && normalizeName(name) !== normalizeName(selectedOption.name)
            ? h('p', { className: 'cm-project-warning', role: 'status' },
                fill(t('differentProject'), { form: projectLabel, report: projectName(name, t) }))
            : null;

          const renderSavedReport = () => {
            if (!viewed) return null;
            const saved = viewed;
            const report = typeof saved.text === 'string' ? saved.text : '';
            const parsed = parseAuditDocument(report);
            const hasMentor = saved.mentor !== null && saved.mentor !== undefined;
            const snapshot = saved.snapshot && typeof saved.snapshot === 'object' ? saved.snapshot : {};
            const meta = trustedReportMeta({
              ...snapshot,
              project: saved.project || snapshot.project,
              ts: saved.ts || saved.date || snapshot.generatedAt,
              reportPath: saved.reportPath || snapshot.reportPath,
              fileCount: saved.fileCount !== undefined && saved.fileCount !== null
                ? saved.fileCount
                : (saved.audit && saved.audit.fileCount !== undefined ? saved.audit.fileCount : snapshot.fileCount),
            }, parsed);
            const metaProject = meta.project || saved.project || snapshot.project;
            const metaTs = meta.ts || saved.ts || saved.date || snapshot.generatedAt;
            const savedModelLine = modelRecordLine(saved);
            const metaFiles = meta.entries;
            const metaCount = metaFiles.length > 0
              ? metaFiles.length
              : (parsed.files.length > 0 ? parsed.files.length
                : (Number.isFinite(Number(meta.fileCount)) && Number(meta.fileCount) > 0 ? Number(meta.fileCount) : undefined));
            const savedWarnings = Array.isArray(saved.warnings) ? saved.warnings.filter(Boolean) : [];
            const savedEvidence = saved.evidence && typeof saved.evidence === 'object'
              ? saved.evidence
              : (snapshot.evidence && typeof snapshot.evidence === 'object' ? snapshot.evidence : null);
            const savedInvalid = saved.evidenceInvalid === true
              || snapshot.evidenceInvalid === true
              || (savedEvidence !== null && !evidenceShapeValid(savedEvidence));
            const dashboardWarning = saved.dashboardWarning || (saved.dashboard && saved.dashboard.ok === false
              ? (saved.dashboard.message || saved.dashboard.error || '')
              : '');
            return h('section', { className: 'cm-card cm-result' },
              h('div', { className: 'cm-result-head' },
                h('div', { className: 'cm-archive-heading' },
                  h('h2', { className: 'cm-h2 cm-archive-title', title: saved.title || saved.topic }, saved.title || saved.topic || t('auditReportTitle')),
                  h('div', { className: 'cm-audit-doc-meta' },
                    h('span', null, t('auditSavedSource')),
                    h('span', null, projectName(metaProject, t)),
                    h('span', null, formatDateTime(metaTs)),
                    Number.isFinite(metaCount) && metaCount >= 0
                      ? h('span', null, fill(t('auditReportMetaFiles'), { count: formatInt(metaCount) })) : null
                  )
                ),
                readingToggle(),
                projectWarning(metaProject)
              ),
              h('div', { className: 'cm-result-body' },
                saved.linkStatus === 'ambiguous' || saved.linkStatus === 'conflict'
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' },
                      t(linkReasonKey(saved.linkStatus, saved.linkReason)))
                  : null,
                saved.disputedWarning
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' }, t('auditDisputedPreserved'))
                  : null,
                dashboardWarning
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' },
                      fill(t('auditDashboardWarning'), { message: dashboardWarning }))
                  : null,
                saved.coverageWarning
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' },
                      typeof saved.coverageWarning === 'string' && saved.coverageWarning !== 'true'
                        ? saved.coverageWarning
                        : t('auditDeleteCoverageWarn'))
                  : null,
                savedWarnings.map((entry, index) => h('p', {
                  key: `saved-warning-${index}`,
                  className: 'cm-note cm-audit-warn',
                  role: 'status',
                }, typeof entry === 'string' ? entry : (entry && entry.message) || '')),
                h('div', { className: 'cm-audit-authorship' },
                  h('span', { className: 'cm-audit-authorship-item' },
                    h('strong', null, t('auditWhoChecked') + ': '),
                    executorText(saved.executor)
                  ),
                  saved.channel && saved.channel !== 'unknown'
                    ? h('span', { className: 'cm-audit-authorship-item' },
                        h('strong', null, t('auditMetaChannel') + ': '),
                        channelText(saved.channel))
                    : null,
                  savedModelLine
                    ? h('span', { className: 'cm-audit-authorship-item' },
                        h('strong', null, t('auditMetaModel') + ': '),
                        savedModelLine)
                    : null,
                  saved.pluginVersion
                    ? h('span', { className: 'cm-audit-authorship-item' },
                        h('strong', null, t('auditMetaVersion') + ': '),
                        saved.pluginVersion)
                    : null,
                  saved.executorSource
                    ? h('span', { className: 'cm-audit-authorship-item' },
                        h('strong', null, t('auditMetaAuthorship') + ': '),
                        authorshipText(saved.executorSource))
                    : null,
                  saved.reviewer
                    ? h('span', { className: 'cm-audit-authorship-item' },
                        h('strong', null, t('auditMetaReviewer') + ': '),
                        saved.reviewer)
                    : null,
                  saved.hasScore || saved.mentor !== null && saved.mentor !== undefined
                    ? h('span', { className: 'cm-audit-authorship-item' },
                        h('strong', null, t('auditWhoRated') + ': '),
                        ratingSourceText(saved.ratingSource) || t('auditHistoryNoScore'))
                    : null
                ),
                savedInvalid
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' }, t('auditEvidenceInvalid'))
                  : (!savedEvidence
                      ? h('p', { className: 'cm-note', role: 'status' }, t('auditEvidenceOld'))
                      : h(EvidenceBoundary, { t }, h(AuditEvidenceView, { evidence: savedEvidence, t, formatInt }))),
                report.trim()
                  ? h(AuditDocumentView, {
                      text: report,
                      formatCount: formatInt,
                      fileCount: metaCount,
                      trustedFiles: metaFiles,
                      cardsShown: savedInvalid || Boolean(savedEvidence),
                      emptyEvidence: savedInvalid || Boolean(savedEvidence && !savedEvidence.items.length),
                      onRate: blocked ? undefined : focusRating,
                      anchorPrefix: 'saved',
                      t,
                    })
                  : h('p', { className: 'cm-note' }, t('auditOpenError')),
                !blocked && h('div', { className: 'cm-audit-rating', ref: ratingRef },
                  h(AuditRating, {
                    key: `${saved.reportPath}:${hasMentor ? saved.mentor : 'none'}:${saved.ratingSource || ''}:${saved.selfScore === null || saved.selfScore === undefined ? '' : saved.selfScore}`,
                    reportPath: saved.reportPath,
                    initialMentor: hasMentor ? saved.mentor : null,
                    initialRatingSource: saved.ratingSource || '',
                    initialReviewer: saved.reviewer || '',
                    initialSelfScore: saved.selfScore,
                    onRated: handleRated,
                    showToast,
                    version: saved.version || '',
                    onVersionConflict: handleVersionConflict,
                  })
                ),
                !blocked && saved.reportPath && saved.linkStatus !== 'ambiguous' && saved.linkStatus !== 'conflict'
                  ? h(ClarifyForm, {
                      key: `clarify:${saved.reportPath}:${saved.version || ''}`,
                      reportPath: saved.reportPath,
                      current: {
                        executor: saved.executor,
                        executorSource: saved.executorSource,
                        channel: saved.channel,
                        provider: saved.provider,
                        model: saved.model,
                        pluginVersion: saved.pluginVersion,
                        ratingSource: saved.ratingSource,
                        reviewer: saved.reviewer,
                        hasScore: saved.hasScore || hasMentor,
                        mentor: hasMentor ? saved.mentor : null,
                      },
                      onRated: handleRated,
                      showToast,
                      version: saved.version || '',
                      onVersionConflict: handleVersionConflict,
                    })
                  : null,
                h('div', { className: 'cm-result-actions' },
                  report.trim() && !savedInvalid
                    ? h('button', {
                        type: 'button',
                        className: 'cm-btn cm-btn-primary',
                        onClick: () => copyReport(officialAuditExport(report, saved.evidenceMarkdown)),
                      }, h(Icon, { name: 'copy', size: 13 }), t('auditCopy'))
                    : null,
                  chatButton()
                ),
                dashboardWarning
                  ? h('div', { className: 'cm-result-actions' },
                      h('button', {
                        type: 'button',
                        className: 'cm-btn',
                        disabled: blocked || dashboardBusy || workBusy,
                        onClick: rebuildDashboard,
                      }, h(Icon, { name: 'refresh', size: 13 }), t('auditRebuildDashboard') || t('auditHistoryRefresh'))
                    )
                  : null,
                h('p', { className: 'cm-note' }, t('auditDisclaimer'))
              )
            );
          };

          const renderResult = () => {
            if (viewed) return renderSavedReport();
            if (!run) return null;
            const r = run;
            const report = r.report || '';
            const hasReport = report.trim().length > 0;
            const stale = r.formRevision !== undefined
              && Number(r.formRevision) !== (Number(formRevision) || 0);
            const savedItem = r.saved && r.saved.reportPath && Array.isArray(history)
              ? history.find(item => item.reportPath === r.saved.reportPath)
              : null;
            const scanInfo = r.scan || (r.progress && r.progress.scan) || null;
            const snapshotInfo = r.snapshot
              || (r.saved && r.saved.snapshot)
              || (r.progress && r.progress.snapshot)
              || null;
            const ratePath = (r.saved && r.saved.reportPath)
              || (savedItem && savedItem.reportPath)
              || (snapshotInfo && snapshotInfo.reportPath)
              || r.reportPath
              || '';
            const canRate = !blocked && r.documentReady !== false && Boolean(ratePath) && !r.saveError;
            const rateVersion = (r.saved && r.saved.version)
              || (savedItem && savedItem.version)
              || r.version
              || '';
            const runModelInfo = r.model || (r.progress && r.progress.model) || null;
            const head = h('div', { className: 'cm-result-head' },
              h('div', null,
                h('h2', { className: 'cm-h2' }, t('auditReportTitle')),
                h('p', { className: 'cm-sub' },
                  [r.projectName || projectLabel, (snapshotInfo?.generatedAt || r.finishedAt || r.generatedAt) && formatDateTime(snapshotInfo?.generatedAt || r.finishedAt || r.generatedAt)].filter(Boolean).join(' · ')),
                modelRunLine(runModelInfo)
                  ? h('p', { className: 'cm-sub cm-model-run' }, modelRunLine(runModelInfo))
                  : null
              ),
              hasReport && !running ? readingToggle() : null,
              projectWarning(r.projectName)
            );
            if (r.status === 'running') {
              return h('section', { className: 'cm-card cm-result', 'aria-busy': 'true' },
                head,
                h('div', { className: 'cm-result-body' },
                  h('div', { className: 'cm-result-status' },
                    h('span', { className: 'cm-spinner', 'aria-hidden': 'true' }),
                    h('div', null,
                      h('strong', null, t('auditRunning')),
                      h('span', null, progressText(r.progress))
                    )
                  ),
                  hasReport
                    ? h(React.Fragment, null,
                        h('p', { className: 'cm-note', role: 'status' }, t('auditPreliminary')),
                        h('pre', { className: 'cm-report-stream' }, stripServiceMarkers(report))
                      )
                    : h('p', { className: 'cm-note' }, t('auditDisclaimer')),
                  renderScanNotes(scanInfo),
                  h('div', { className: 'cm-result-actions' },
                    h('button', { type: 'button', className: 'cm-btn', onClick: stopAudit },
                      h(Icon, { name: 'stop', size: 13 }), t('stop')
                    )
                  )
                )
              );
            }
            if (r.status === 'partial') {
              const partial = r.partial || {};
              const memos = Array.isArray(partial.memos) ? partial.memos : [];
              const totalBatches = Number(partial.totalBatches) || Number(r.progress && r.progress.totalBatches) || memos.length || 0;
              const completedBatches = Number(partial.completedBatches) || memos.length;
              const batchInfo = partial.failedBatch
                ? fill(t('auditPartialFailed'), {
                    index: formatInt(partial.failedBatch),
                    total: formatInt(totalBatches),
                  })
                : fill(t('auditPartialBatch'), {
                    index: formatInt(completedBatches),
                    total: formatInt(totalBatches),
                  });
              const allMemoText = () => memos.map(memo => (
                `${fill(t('auditPartialBatch'), {
                  index: formatInt(memo.index),
                  total: formatInt(memo.total || totalBatches),
                })}\n${Array.isArray(memo.files) && memo.files.length > 0 ? memo.files.join('\n') : ''}\n\n${memo.text || ''}`
              )).join('\n\n---\n\n');
              return h('section', { className: 'cm-card cm-result' },
                head,
                h('div', { className: 'cm-result-body' },
                  h('div', { className: 'cm-result-status', role: 'alert' },
                    h('span', {
                      style: {
                        color: 'var(--cm-text-warn)',
                        display: 'inline-flex',
                        flex: 'none',
                      },
                    }, h(Icon, { name: 'alert', size: 16 })),
                    h('div', null,
                      h('strong', null, t('auditPartialTitle')),
                      h('span', null, batchInfo)
                    )
                  ),
                  h('p', { className: 'cm-note' }, t('auditPartialNote')),
                  partial.reason || r.error
                    ? h('p', { className: 'cm-note cm-audit-warn', role: 'alert' }, partial.reason || r.error)
                    : null,
                  memos.map((memo, index) => h('details', {
                    key: `memo-${index}`,
                    className: 'cm-audit-memo',
                    open: true,
                  },
                    h('summary', null, fill(t('auditPartialMemo'), {
                      index: formatInt(memo.index || index + 1),
                      total: formatInt(memo.total || totalBatches || memos.length),
                      files: Array.isArray(memo.files) ? memo.files.join(', ') : '',
                    })),
                    h('pre', { className: 'cm-report-stream' }, memo.text || ''),
                    h('div', { className: 'cm-result-actions' },
                      h('button', {
                        type: 'button',
                        className: 'cm-mini-btn',
                        onClick: () => copyReport(memo.text || '', t('auditPartialCopied')),
                      }, h(Icon, { name: 'copy', size: 12 }), t('auditPartialCopy'))
                    )
                  )),
                  h('div', { className: 'cm-result-actions' },
                    memos.length > 0
                      ? h('button', {
                          type: 'button',
                          className: 'cm-btn cm-btn-primary',
                          onClick: () => copyReport(allMemoText(), t('auditPartialCopied')),
                        }, h(Icon, { name: 'copy', size: 13 }), t('auditPartialCopyAll'))
                      : null,
                    chatButton()
                  ),
                  h('p', { className: 'cm-note' }, t('auditDisclaimer'))
                )
              );
            }
            const successful = r.status === 'done';
            const evidence = r.evidence
              || (snapshotInfo && snapshotInfo.evidence && typeof snapshotInfo.evidence === 'object' ? snapshotInfo.evidence : null)
              || (r.saved && r.saved.snapshot && r.saved.snapshot.evidence && typeof r.saved.snapshot.evidence === 'object'
                ? r.saved.snapshot.evidence
                : null);
            const structuredItems = evidence && Array.isArray(evidence.items) && evidence.items.length > 0;
            const parsed = hasReport ? parseAuditDocument(report) : null;
            const meta = trustedReportMeta({
              ...(snapshotInfo || {}),
              project: r.projectName || (snapshotInfo && snapshotInfo.project) || '',
              ts: (snapshotInfo && snapshotInfo.generatedAt) || r.finishedAt || r.generatedAt || '',
              reportPath: ratePath,
              fileCount: snapshotInfo && snapshotInfo.fileCount !== undefined && snapshotInfo.fileCount !== null
                ? snapshotInfo.fileCount
                : (snapshotInfo && Array.isArray(snapshotInfo.files) ? snapshotInfo.files.length : undefined),
            }, parsed);
            const metaProject = meta.project || r.projectName
              || (selectedOption ? selectedOption.name : project);
            const metaTs = meta.ts || r.finishedAt || r.generatedAt || '';
            const metaFiles = meta.entries;
            const metaCount = metaFiles.length > 0
              ? metaFiles.length
              : (parsed && parsed.files.length > 0 ? parsed.files.length : undefined);
            const warnings = Array.isArray(r.warnings) ? r.warnings.filter(Boolean) : [];
            const dashboardWarning = r.dashboardWarning
              || (r.dashboard && r.dashboard.ok === false
                ? (r.dashboard.message || r.dashboard.error || '')
                : '')
              || (r.saved && r.saved.dashboard && r.saved.dashboard.ok === false
                ? (r.saved.dashboard.message || r.saved.dashboard.error || '')
                : '')
              || (r.saved && r.saved.dashboardWarning)
              || '';
            return h('section', { className: 'cm-card cm-result' },
              head,
              h('div', { className: 'cm-result-body' },
                r.status === 'error'
                  ? h('div', { className: 'cm-result-status', role: 'alert' },
                      h('span', {
                        style: {
                          color: 'var(--cm-text-error)',
                          display: 'inline-flex',
                          flex: 'none',
                        },
                      }, h(Icon, { name: 'alert', size: 16 })),
                      h('div', null,
                        h('strong', null, t('auditError')),
                        h('span', null, r.error || t('auditError'))
                      )
                    )
                  : h('div', { className: 'cm-result-status', role: 'status' },
                      h('span', {
                        style: {
                          color: successful
                            ? 'var(--cm-text-success)'
                            : 'var(--cm-text-warn)',
                          display: 'inline-flex',
                          flex: 'none',
                        },
                      }, h(Icon, { name: successful ? 'check' : 'alert', size: 16 })),
                      h('div', null,
                        h('strong', null, successful ? t('auditDone') : t('auditStopped')),
                        r.status === 'stopped' && r.error ? h('span', null, r.error) : null
                      )
                    ),
                stale ? h('p', { className: 'cm-note', role: 'status' }, t('auditStale')) : null,
                !successful && r.status !== 'error' && !hasReport
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'alert' }, t('auditConnectionLost'))
                  : null,
                ratePath && r.documentReady !== false
                  ? h('p', { className: 'cm-note', role: 'status' },
                      fill(t('auditSaved'), { path: ratePath }),
                      ' ',
                      r.saveError ? '' : t('auditSavedScore'))
                  : null,
                r.saveError
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'alert' },
                      fill(t('auditSaveError'), { message: r.saveError }))
                  : null,
                successful && r.documentReady === false
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' }, t('auditDocumentNotReady'), ratePath ? ' ' + ratePath : '')
                  : null,
                dashboardWarning
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' },
                      fill(t('auditDashboardWarning'), { message: dashboardWarning }))
                  : null,
                r.coverageError
                  ? h('p', { className: 'cm-note cm-audit-warn', role: 'status' },
                      typeof r.coverageError === 'string' && r.coverageError !== 'true'
                        ? r.coverageError
                        : t('auditDeleteCoverageWarn'))
                  : null,
                warnings.map((entry) => {
                  if (entry && typeof entry === 'object') return entry.message || '';
                  const code = typeof entry === 'string' ? entry : '';
                  if (code === 'dashboardError' && dashboardWarning) return '';
                  if (code === 'coverageError' && r.coverageError) return '';
                  if (code === 'saveError' && r.saveError) return '';
                  if (code === 'document-pending' && r.documentReady === false) return '';
                  if (code === 'finalize-pending') return t('auditWarningFinalizePending');
                  if (code === 'cleanup-pending') return t('auditWarningCleanupPending');
                  if (code === 'dashboardError') return t('auditWarningDashboard');
                  if (code === 'coverageError') return t('auditWarningCoverage');
                  if (code === 'saveError') return t('auditWarningSave');
                  return code ? t('auditWarningOther') : '';
                }).filter(Boolean).map((text, index) => h('p', {
                  key: `run-warning-${index}`,
                  className: 'cm-note cm-audit-warn',
                  role: 'status',
                }, text)),
                renderScanNotes(scanInfo),
                evidence
                  ? h(EvidenceBoundary, { t }, h(AuditEvidenceView, { evidence, t, formatInt }))
                  : null,
                hasReport
                  ? h(AuditDocumentView, {
                      text: report,
                      sourceLabel: t('auditNewSource'),
                      projectLabel: metaProject,
                      timeLabel: metaTs ? formatDateTime(metaTs) : '',
                      formatCount: formatInt,
                      fileCount: metaCount,
                      trustedFiles: metaFiles,
                      cardsShown: Boolean(evidence),
                      emptyEvidence: Boolean(evidence && !evidence.items.length),
                      onRate: canRate ? focusRating : undefined,
                      anchorPrefix: 'fresh',
                      t,
                    })
                  : h('p', { className: 'cm-note' }, t('auditError')),
                canRate
                  ? h('div', { className: 'cm-audit-rating', ref: ratingRef },
                      h(AuditRating, {
                        key: `${ratePath}:${savedItem && savedItem.mentor !== null && savedItem.mentor !== undefined ? savedItem.mentor : 'none'}`,
                        reportPath: ratePath,
                        initialMentor: savedItem && savedItem.mentor !== undefined ? savedItem.mentor : null,
                        initialRatingSource: (savedItem && savedItem.ratingSource) || '',
                        initialReviewer: (savedItem && savedItem.reviewer) || '',
                        initialSelfScore: savedItem ? savedItem.selfScore : null,
                        onRated: handleRated,
                        showToast,
                        version: rateVersion,
                        onVersionConflict: handleVersionConflict,
                      })
                    )
                  : null,
                canRate ? h(ClarifyForm, {
                  key: `clarify:${ratePath}:${rateVersion}`,
                  reportPath: ratePath,
                  current: (() => {
                    const item = savedItem || r.saved || {};
                    return {
                      executor: item.executor,
                      executorSource: item.executorSource,
                      channel: item.channel,
                      provider: item.provider,
                      model: item.model,
                      pluginVersion: item.pluginVersion,
                      ratingSource: item.ratingSource,
                      reviewer: item.reviewer,
                      hasScore: item.hasScore || (item.mentor !== null && item.mentor !== undefined),
                      mentor: item.mentor !== undefined ? item.mentor : null,
                    };
                  })(),
                  onRated: handleRated,
                  showToast,
                  version: rateVersion,
                  onVersionConflict: handleVersionConflict,
                }) : null,
                h('div', { className: 'cm-result-actions' },
                  hasReport
                    ? h('button', { type: 'button', className: 'cm-btn cm-btn-primary', onClick: () => copyReport() },
                        h(Icon, { name: 'copy', size: 13 }), t('auditCopy')
                      )
                    : null,
                  !successful
                    ? h('button', {
                        type: 'button',
                        className: 'cm-btn',
                        disabled: !canRun,
                        onClick: runAudit,
                      }, h(Icon, { name: 'refresh', size: 13 }), t('auditRunAgain'))
                    : null,
                  r.status === 'error' || r.status === 'stopped'
                    ? h('button', {
                        type: 'button',
                        className: 'cm-btn',
                        disabled: historyLoading,
                        onClick: () => loadHistory(false),
                        }, h(Icon, { name: 'refresh', size: 13 }), t('auditHistoryRefresh'))
                      : null,
                  (r.coverageError || dashboardWarning)
                    ? h('button', {
                        type: 'button',
                        className: 'cm-btn',
                        disabled: blocked || dashboardBusy || workBusy || (r.coverageError && loadingFiles),
                        onClick: dashboardWarning ? rebuildDashboard : refreshCoverage,
                      }, h(Icon, { name: 'refresh', size: 13 }),
                        dashboardWarning
                          ? (t('auditRebuildDashboard') || t('auditHistoryRefresh'))
                          : (t('auditCoverageRefresh') || t('auditHistoryRefresh')))
                    : null,
                  chatButton()
                ),
                h('p', { className: 'cm-note' }, t('auditDisclaimer'))
              )
            );
          };

          return h(React.Fragment, null,
            h('div', {
              className: 'cm-live',
              role: 'status',
              'aria-live': 'polite',
              'aria-atomic': 'true',
            },
              h('div', { className: 'cm-sr' }, run && run.status === 'running' ? progressText(run.progress) : ''),
              toast ? h('div', {
                className: 'cm-toast',
                onMouseEnter: () => pauseToast('hover'),
                onMouseLeave: () => resumeToast('hover'),
                onFocus: () => pauseToast('focus'),
                onBlur: event => {
                  if (event.relatedTarget && event.currentTarget && event.currentTarget.contains(event.relatedTarget)) return;
                  resumeToast('focus');
                },
              },
                h('span', null, toast),
                h('button', {
                  type: 'button',
                  className: 'cm-mini-btn',
                  onClick: dismissToast,
                }, t('dismiss'))
              ) : null
            ),
            h('div', {
              ref: rootRef,
              className: cx(
                'cm-work', isReading && 'cm-reading',
                !run && !viewed && 'cm-work-solo',
                narrowPanel && 'cm-work-narrow',
                widePanel && 'cm-work-wide'
              ),
            },
              renderSetup(),
              h('div', { id: 'cm-audit-result', tabIndex: -1, className: 'cm-audit-result-slot' },
                renderResult())
            )
          );
        }

        function Page(props) {
          const useWs = props && typeof props.useWorkspaces === 'function' ? props.useWorkspaces : noWorkspaces;
          const workspaceItems = useWs(selectWorkspaceItems);
          const [data, setData] = useState(null);
          const [error, setError] = useState(null);
          const [loading, setLoading] = useState(true);
          const [refreshing, setRefreshing] = useState(false);
          const [project, setProject] = useState('');
          const [tab, setTab] = useState('code');
          const [expanded, setExpanded] = useState(false);
          const [dueExpanded, setDueExpanded] = useState(false);
          const [weakExpanded, setWeakExpanded] = useState(false);
          const [quality, setQuality] = useState({ project: '', executor: '', channel: '', model: '', source: '' });
          const [qualityOpen, setQualityOpen] = useState(false);
          const [progressView, setProgressView] = useState('checks');
          const [action, setAction] = useState(null);
          const [busy, setBusy] = useState(false);
          const [workBusy, setWorkBusy] = useState(false);
          const busyRef = useRef(false);
          const requestSeq = useRef(0);
          const loadedOnce = useRef(false);
          const anyBusy = busy || workBusy;
          const qualityRef = useRef(quality);
          qualityRef.current = quality;
          const pageTabBase = useUniqueId('page-tab');
          const pageTabId = index => `${pageTabBase}-${index}`;
          const pagePanelId = index => `${pageTabBase}-panel-${index}`;
          const activatePageTab = index => setTab(index === 1 ? 'progress' : 'code');

          const load = useCallback(async (nextProject, qualityOverride) => {
            const seq = ++requestSeq.current;
            if (loadedOnce.current) setRefreshing(true);
            else setLoading(true);
            setError(null);
            try {
              const activeQuality = qualityOverride || qualityRef.current || {};
              const params = new URLSearchParams();
              if (nextProject) params.set('project', nextProject);
              params.set('aqProject', activeQuality.project || 'all');
              if (activeQuality.executor) params.set('aqExecutor', activeQuality.executor);
              if (activeQuality.channel) params.set('aqChannel', activeQuality.channel);
              if (activeQuality.model) params.set('aqModel', activeQuality.model);
              if (activeQuality.source) params.set('aqSource', activeQuality.source);
              const url = `${API}?${params.toString()}`;
              const response = await fetch(url, {
                method: 'GET',
                headers: { accept: 'application/json', 'accept-language': currentLocaleTag() },
                credentials: 'same-origin',
                cache: 'no-store',
              });
              if (!response.ok) throw new Error(`http-${response.status}`);
              const payload = await response.json();
              if (!payload || typeof payload !== 'object' || typeof payload.hasData !== 'boolean') {
                throw new Error('bad-payload');
              }
              if (seq !== requestSeq.current) return;
              loadedOnce.current = true;
              setData(payload);
              setProject(nextProject);
              setExpanded(false);
              setDueExpanded(false);
              setWeakExpanded(false);
              setError(null);
            } catch (reason) {
              if (seq !== requestSeq.current) return;
              setError(reason && reason.message ? reason.message : 'request-failed');
            } finally {
              if (seq === requestSeq.current) {
                setLoading(false);
                setRefreshing(false);
              }
            }
          }, []);

          useEffect(() => {
            load('');
          }, [load]);

          useEffect(() => {
            if (tab === 'progress') load(project);
          }, [tab, quality]);

          const updateQuality = patch => {
            setQuality(prev => ({ ...prev, ...patch }));
          };

          const runAction = useCallback(async (mode, prompt) => {
            if (busyRef.current) return;
            const workspacePath = data && data.workspacePath;
            if (!workspacePath) return;
            busyRef.current = true;
            setBusy(true);
            setAction(null);
            let promptQueued = false;
            try {
              const workspaces = ctx.get('workspaces');
              const uiWorkspace = ctx.get('uiWorkspace');
              if (!workspaces || !uiWorkspace) throw new Error('workspace-services-unavailable');
              const workspace = await workspaces.create({ path: workspacePath });
              if (!workspace || !workspace.workspaceId) throw new Error('workspace-not-created');
              if (mode === 'open') {
                await uiWorkspace.openWorkspace(workspace.workspaceId);
              } else {
                uiWorkspace.startSession(workspace.workspaceId, {
                  prompt,
                  whenDraftExists: 'keep',
                });
                promptQueued = true;
              }
            } catch {
              setAction({ type: mode === 'open' ? 'open' : 'prompt', prompt: mode === 'open' ? '' : prompt, copied: 'idle', phase: 'failed' });
            } finally {
              busyRef.current = false;
              setBusy(false);
              if (promptQueued) {
                setAction({ type: 'prompt', prompt, copied: 'idle', phase: 'started' });
              }
            }
          }, [data]);

          const copyPrompt = useCallback(async () => {
            if (!action || !action.prompt) return;
            try {
              await navigator.clipboard.writeText(action.prompt);
              setAction(current => (current ? { ...current, copied: 'ok' } : current));
            } catch {
              setAction(current => (current ? { ...current, copied: 'fail' } : current));
            }
          }, [action]);

          const onRefresh = () => {
            if (!loading && !refreshing) load(project);
          };
          const onChangeProject = event => {
            const next = event.target.value;
            if (next !== project) {
              setAction(null);
              load(next);
            }
          };

          const canAct = Boolean(data && data.workspacePath) && !anyBusy;

          const header = () => {
            const projects = (data && data.projects) || [];
            return h('header', { className: 'cm-head' },
              h('div', { className: 'cm-brand' },
                h('span', { className: 'cm-logo' }, h(SidebarIcon, { size: 22 })),
                h('div', null,
                  h('h1', { className: 'cm-title' }, t('title')),
                  h('p', { className: 'cm-subtitle' }, t('subtitle'))
                )
              ),
              h('div', { className: 'cm-controls' },
                h('div', { className: 'cm-tabs', role: 'tablist', 'aria-label': t('tabsLabel') },
                  h('button', {
                    type: 'button',
                    role: 'tab',
                    id: pageTabId(0),
                    'aria-controls': pagePanelId(0),
                    'aria-selected': tab === 'code',
                    tabIndex: tab === 'code' ? 0 : -1,
                    className: cx('cm-tab', tab === 'code' && 'is-active'),
                    onClick: () => setTab('code'),
                    onKeyDown: event => onTablistKeyDown(event, activatePageTab),
                  }, t('tabCode')),
                  h('button', {
                    type: 'button',
                    role: 'tab',
                    id: pageTabId(1),
                    'aria-controls': pagePanelId(1),
                    'aria-selected': tab === 'progress',
                    tabIndex: tab === 'progress' ? 0 : -1,
                    className: cx('cm-tab', tab === 'progress' && 'is-active'),
                    onClick: () => setTab('progress'),
                    onKeyDown: event => onTablistKeyDown(event, activatePageTab),
                  }, t('tabProgress'))
                ),
                tab === 'progress' ? h(React.Fragment, null,
                  h('label', { className: 'cm-select-wrap' },
                    h('span', { className: 'cm-sr' }, t('allProjects')),
                    h('select', {
                      className: 'cm-select',
                      value: project,
                      onChange: onChangeProject,
                      disabled: loading || refreshing || anyBusy || !data || projects.length === 0,
                      'aria-label': t('allProjects'),
                    },
                      h('option', { value: '' }, t('allProjects')),
                      projects.map(name => h('option', { key: name, value: name }, projectName(name, t)))
                    )
                  ),
                  h('button', {
                    type: 'button',
                    className: 'cm-icon-btn',
                    onClick: onRefresh,
                    disabled: loading || refreshing || anyBusy,
                    'aria-label': t('refresh'),
                    title: t('refresh'),
                  }, h(Icon, { name: 'refresh', size: 16, className: refreshing ? 'cm-spin' : undefined })),
                  data && data.hasData ? h(React.Fragment, null,
                    h('button', {
                      type: 'button',
                      className: 'cm-btn cm-btn-primary',
                      onClick: () => setTab('code'),
                    }, h(Icon, { name: 'review', size: 14 }), h('span', null, t('startAudit'))),
                    h('button', {
                      type: 'button',
                      className: 'cm-btn cm-btn-ghost',
                      onClick: () => runAction('prompt', t('promptStart')),
                      disabled: !canAct,
                    }, h(Icon, { name: 'chat', size: 14 }), h('span', null, t('askChat')))
                  ) : null
                ) : null
              )
            );
          };

          const renderAction = () => {
            if (!action) return null;
            if (action.type === 'prompt') {
              const started = action.phase === 'started';
              const copiedOk = action.copied === 'ok';
              return h('div', { className: cx('cm-banner', started ? 'cm-banner-info' : 'cm-banner-error'), role: started ? 'status' : 'alert' },
                h('div', { className: 'cm-banner-main' },
                  h(Icon, { name: started ? 'check' : 'alert', size: 16 }),
                  h('div', null,
                    h('strong', null, t(started ? 'actionStartedTitle' : 'actionFailed')),
                    h('p', { className: 'cm-banner-text' },
                      copiedOk ? t('copied') : action.copied === 'fail' ? t('copyFailed') : t(started ? 'actionStartedText' : 'copyHint')
                    ),
                    action.copied === 'fail'
                      ? h('textarea', {
                          className: 'cm-copy-box',
                          readOnly: true,
                          value: action.prompt,
                          rows: 4,
                          'aria-label': t('copyPrompt'),
                          onFocus: event => event.target.select(),
                        })
                      : null
                  )
                ),
                h('div', { className: 'cm-banner-actions' },
                  h('button', {
                    type: 'button',
                    className: 'cm-btn cm-btn-primary',
                    onClick: copyPrompt,
                  }, h(Icon, { name: copiedOk ? 'check' : 'copy', size: 14 }), h('span', null, copiedOk ? t('copied') : t('copyPrompt'))),
                  h('button', {
                    type: 'button',
                    className: 'cm-btn cm-btn-ghost',
                    onClick: () => setAction(null),
                  }, t('dismiss'))
                )
              );
            }
            return h('div', { className: 'cm-banner cm-banner-error', role: 'alert' },
              h('div', { className: 'cm-banner-main' },
                h(Icon, { name: 'alert', size: 16 }),
                h('div', null,
                  h('strong', null, t('actionOpenFailed')),
                  h('p', { className: 'cm-banner-text' }, t('openManually'))
                )
              ),
              h('div', { className: 'cm-banner-actions' },
                h('button', {
                  type: 'button',
                  className: 'cm-btn cm-btn-ghost',
                  onClick: () => setAction(null),
                }, t('dismiss'))
              )
            );
          };

          const renderRefreshError = () => (error && data
            ? h('div', { className: 'cm-banner cm-banner-warn', role: 'status' },
                h('div', { className: 'cm-banner-main' },
                  h(Icon, { name: 'alert', size: 16 }),
                  h('span', { className: 'cm-banner-text' }, t('refreshError'))
                ),
                h('div', { className: 'cm-banner-actions' },
                  h('button', {
                    type: 'button',
                    className: 'cm-btn cm-btn-ghost',
                    onClick: onRefresh,
                    disabled: refreshing || anyBusy,
                  }, t('retry'))
                )
              )
            : null);

          const openAuditFromProgress = useCallback((request) => {
            writeStored(auditStore, 'audit.intent', {
              token: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
              ...request,
            });
            writeStored(wbStore, 'wb.mode', 'project');
            setTab('code');
          }, []);

          const isCodeNext = next => Boolean(next) && (next.codeKind === true || isCodeWorkRecord(next)
            || next.reason === 'limitations' || next.reason === 'audit');
          const renderNext = () => {
            const next = data.next;
            if (!next) return null;
            const codeKind = isCodeNext(next);
            const isLimitations = next.reason === 'limitations';
            const isAudit = next.reason === 'audit';
            const isUnclear = next.reason === 'unclear' && !codeKind;
            const isDue = next.reason === 'due' && !codeKind;
            const showLimitations = isLimitations || (codeKind && !isAudit);
            const titleKey = showLimitations
              ? 'nextLimitationsTitle'
              : isAudit
                ? 'nextAuditTitle'
                : isUnclear
                  ? 'nextUnclearTitle'
                  : isDue
                    ? 'nextDueTitle'
                    : 'nextRecentTitle';
            const title = fill(t(titleKey), { topic: next.topic });
            const description = showLimitations
              ? fill(t('nextLimitationsText'), {
                  topic: next.topic,
                  unclear: next.unclear || '—',
                })
              : isAudit
                ? `${t('nextRecentPrefix')} ${projectName(next.project, t)}. ${t('nextRecentSuffix')}`
                : isUnclear
                  ? `${t('nextUnclearPrefix')} ${fill(t('nextUnclearBody'), { topic: next.topic, unclear: next.unclear })} ${t('nextUnclearSuffix')}`
                  : isDue
                    ? t('nextDueText')
                    : `${t('nextRecentPrefix')} ${projectName(next.project, t)}. ${t('nextRecentSuffix')}`;
            const linkStatus = next.reportLinkStatus || (next.reportPath ? 'linked' : 'none');
            const hasReport = Boolean(next.reportPath) && linkStatus === 'linked';
            const primaryLabel = isDue
              ? t('checkMe')
              : isUnclear
                ? t('explainAgain')
                : hasReport
                  ? t('nextAuditOpenReport')
                  : codeKind
                    ? t('nextAuditHistory')
                    : t('checkCode');
            const primaryPrompt = isDue ? promptCheck(next) : isUnclear ? promptClarify(next) : promptAuditTopic(next);
            const openReportOrHistory = () => {
              openAuditFromProgress({
                project: next.project,
                reportPath: hasReport ? next.reportPath : '',
                reportVersion: hasReport && typeof next.reportVersion === 'string' ? next.reportVersion : '',
                reportLinkStatus: linkStatus,
                reportLinkReason: next.reportLinkReason || next.linkReason || '',
                topic: next.topic,
                date: next.date,
              });
            };
            const chips = [
              h('span', { className: 'cm-chip', key: 'project' }, projectName(next.project, t)),
            ];
            if (next.kind) {
              chips.push(h('span', { className: 'cm-chip', key: 'kind' }, kindText(next.kind)));
            }
            if (next.date) {
              chips.push(h('span', { className: 'cm-chip', key: 'date' }, formatDate(next.date)));
            }
            return h('section', { className: `cm-card cm-next cm-next-${next.reason}` },
              h('div', { className: 'cm-next-main' },
                h('div', { className: 'cm-eyebrow' }, h(Icon, { name: 'spark', size: 13 }), h('span', null, t('nextStep'))),
                h('h2', { className: 'cm-next-title' }, title),
                h('p', { className: 'cm-next-desc' }, description),
                h('div', { className: 'cm-chips' }, chips)
              ),
              h('div', { className: 'cm-next-actions' },
                h('button', {
                  type: 'button',
                  className: 'cm-btn cm-btn-primary',
                  onClick: codeKind ? openReportOrHistory : () => runAction('prompt', primaryPrompt),
                  disabled: codeKind ? false : !canAct,
                }, h(Icon, {
                  name: codeKind ? (hasReport ? 'file' : 'folder') : isDue ? 'target' : isUnclear ? 'chat' : 'review',
                  size: 14,
                }), h('span', null, primaryLabel)),
                codeKind
                  ? h('button', {
                      type: 'button',
                      className: 'cm-btn cm-btn-ghost',
                      onClick: () => runAction('prompt', promptAuditTopic(next)),
                      disabled: !canAct,
                    }, h(Icon, { name: 'review', size: 13 }), h('span', null, t('nextAuditContinue')))
                  : null,
                isUnclear
                  ? h('button', {
                      type: 'button',
                      className: 'cm-btn cm-btn-ghost',
                      onClick: () => runAction('prompt', promptCheck(next)),
                      disabled: !canAct,
                    }, h('span', null, t('checkMe')))
                  : null
              )
            );
          };

          const renderKpis = (learning, forChecks = false) => {
            const mentors = learning.filter(row => Number.isFinite(row.mentor));
            const averages = data.learningAverages || {};
            const learningDue = Array.isArray(data.due)
              ? data.due.filter(item => !isCodeWorkRecord(item) && !isCodeWorkKind(item.kind))
              : null;
            const dueCount = learningDue ? learningDue.length : data.dueCount;
            const overdueCount = learningDue
              ? learningDue.filter(item => item.reviewNext && item.reviewNext < data.today).length
              : data.overdueCount;
            const dueNote = dueCount > 0
              ? (overdueCount > 0 ? `${t('kpiDueOverdue')}: ${overdueCount}` : t('today'))
              : t('kpiDueNone');
            const metric = (key, label, value, unit, note, tone) => h('div', { key, className: 'cm-metric' },
              h('span', { className: 'cm-metric-label' }, label),
              h('span', { className: cx('cm-metric-value', tone ? `cm-tone-${tone}` : '') },
                value,
                unit ? h('span', { className: 'cm-metric-unit' }, unit) : null
              ),
              h('span', { className: 'cm-metric-note' }, note)
            );
            if (forChecks) {
              const average = mentors.length ? mentors.reduce((sum, row) => sum + row.mentor, 0) / mentors.length : null;
              return h('section', { className: 'cm-metrics', 'aria-label': t('metricsLabel') },
                metric('total', t('checkCount'), formatInt(learning.length), '', t('kpiSessionsNote')),
                metric('average', t('checkAvg'), formatAvg(average), mentors.length ? '/10' : '', mentors.some(row => row.ratingSource === 'self') ? t('checkSelf') : fill(t('checkScored'), { count: formatInt(mentors.length) })),
                metric('latest', t('checkLatest'), mentors.length ? formatScore(mentors[0].mentor) : '—', mentors.length ? '/10' : '',
                  mentors.length ? formatDateTime(mentors[0].ts) : t('chartEmpty')),
                metric('unrated', t('checkUnrated'), formatInt(learning.length - mentors.length), '', t('checkScope'))
              );
            }
            return h('section', { className: 'cm-metrics', 'aria-label': t('metricsLabel') },
              metric('sessions', t('kpiSessions'), String(learning.length), '', t('kpiSessionsNote'), ''),
              metric('mentor', t('kpiMentor'), formatAvg(averages.mentor), averages.mentor == null ? '' : '/10',
                fill(t('kpiMentorScored'), {
                  scored: formatInt(mentors.length),
                  total: formatInt(learning.length),
                }), 'mentor'),
              metric('learner', t('kpiLearner'), formatAvg(averages.learner), averages.learner == null ? '' : '/10',
                t('kpiLearnerNote'), 'learner'),
              metric('due', t('kpiDue'), String(dueCount), '', dueNote, dueCount > 0 ? 'due' : '')
            );
          };

          const studyItems = list => (list || []).filter(item => !isCodeWorkRecord(item) && !isCodeWorkKind(item.kind));
          const renderDue = items => {
            return h('section', { className: 'cm-card cm-side-card' },
              h('div', { className: 'cm-card-head' },
                h('div', null,
                  h('h2', { className: 'cm-h2' }, t('dueTitle')),
                  h('p', { className: 'cm-sub' }, t('dueSubtitle'))
                ),
                items.length > 0 ? h('span', { className: 'cm-count' }, String(items.length)) : null
              ),
              items.length === 0
                ? h('p', { className: 'cm-empty-line' }, t('dueEmpty'))
                : h('div', { className: 'cm-list' },
                    (dueExpanded ? items : items.slice(0, 6)).map(item => {
                      const isOverdue = item.reviewNext < data.today;
                      const isToday = item.reviewNext === data.today;
                      const score = item.learner === null || item.learner === undefined
                        ? t('noScoreShort')
                        : `${formatScore(item.learner)}/10`;
                      return h('button', {
                        key: `${item.project}|${item.topic}|${item.reviewNext}`,
                        type: 'button',
                        className: 'cm-rowbtn',
                        onClick: () => runAction('prompt', promptCheck(item)),
                        disabled: !canAct,
                        title: t('checkMe'),
                        'aria-label': `${t('checkMe')}: ${item.topic}`,
                      },
                        h('span', { className: cx('cm-due-date', isOverdue ? 'is-overdue' : isToday ? 'is-today' : '') },
                          h('strong', null, formatDate(item.reviewNext)),
                          h('small', null, isOverdue ? t('overdue') : isToday ? t('today') : '')
                        ),
                        h('span', { className: 'cm-row-main' },
                          h('span', { className: 'cm-row-title' }, item.topic),
                          h('span', { className: 'cm-row-meta' }, `${projectName(item.project, t)} · ${t('learner')} ${score}`)
                        ),
                        h('span', { className: 'cm-row-arrow' }, h(Icon, { name: 'arrow', size: 14 }))
                      );
                    }),
                    items.length > 6
                      ? h('button', {
                          type: 'button',
                          className: 'cm-more-btn',
                          onClick: () => setDueExpanded(value => !value),
                        }, dueExpanded ? t('collapse') : fill(t('showAllList'), { count: items.length }))
                      : null
                  )
            );
          };

          const renderWeak = items => {
            return h('section', { className: 'cm-card cm-side-card' },
              h('div', { className: 'cm-card-head' },
                h('div', null,
                  h('h2', { className: 'cm-h2' }, t('weakTitle')),
                  h('p', { className: 'cm-sub' }, t('weakSubtitle'))
                )
              ),
              items.length === 0
                ? h('p', { className: 'cm-empty-line' }, t('weakEmpty'))
                : h('div', { className: 'cm-list' },
                      (weakExpanded ? items : items.slice(0, 6)).map(item => h('button', {
                      key: `${item.project}|${item.topic}`,
                      type: 'button',
                      className: 'cm-rowbtn cm-weak-row',
                      onClick: () => runAction('prompt', promptCheck(item)),
                      disabled: !canAct,
                      title: t('checkMe'),
                      'aria-label': `${t('checkMe')}: ${item.topic}`,
                    },
                      h('span', { className: 'cm-row-main' },
                        h('span', { className: 'cm-weak-top' },
                          h('span', { className: 'cm-row-title' }, item.topic),
                          h('span', { className: 'cm-weak-score' }, `${formatScore(item.learner)}/10`)
                        ),
                        h('span', { className: 'cm-weak-meta' }, projectName(item.project, t)),
                        h('span', { className: 'cm-bar' },
                          h('span', {
                            className: 'cm-bar-fill',
                            style: { width: `${Math.max(0, Math.min(10, item.learner)) * 10}%` },
                          })
                        )
                      )
                    )),
                    items.length > 6
                      ? h('button', {
                          type: 'button',
                          className: 'cm-more-btn',
                          onClick: () => setWeakExpanded(value => !value),
                        }, weakExpanded ? t('collapse') : fill(t('showAllList'), { count: items.length }))
                      : null
                  )
            );
          };

          const scoreBlock = (label, value, note, tone) => h('div', { className: 'cm-score' },
            h('span', { className: 'cm-score-label' }, label),
            h('span', { className: cx('cm-score-value', tone ? `cm-tone-${tone}` : '') },
              value === null || value === undefined ? t('noScoreShort') : formatScore(value),
              value === null || value === undefined ? null : h('span', { className: 'cm-score-max' }, '/10')
            ),
            note ? h('span', { className: 'cm-score-note' }, note) : null
          );
          const mentorScore = record => {
            const source = record.ratingSource
              || (record.mentorBy === 'self' ? 'self' : record.mentorBy === 'user' ? 'user_entered' : '');
            return scoreBlock(t('mentor'), record.mentor, source ? ratingSourceText(source) : null, 'mentor');
          };
          const renderUnclear = (record, label) => {
            const items = record.unclear || [];
            if (!items.length) return null;
            return h('div', { className: 'cm-chips cm-chips-left' },
              items.slice(0, 3).map((item, index) =>
                h('span', { className: 'cm-chip cm-chip-warn', key: index }, label + ' ' + item)),
              items.length > 3 ? h('span', { className: 'cm-chip' }, '+' + (items.length - 3)) : null);
          };
          const renderRecent = (items) => {
            items = Array.isArray(items) ? items : [];
            const visible = expanded ? items : items.slice(0, RECENT_PAGE);
            return h('section', { className: 'cm-card cm-recent' },
              h('div', { className: 'cm-card-head' },
                h('div', null,
                  h('h2', { className: 'cm-h2' }, t('recentTitle')),
                  h('p', { className: 'cm-sub' }, t('recentSubtitle'))
                )
              ),
              h('div', { className: 'cm-list' },
                visible.map((record, recordIndex) => {
                  return h('article', {
                    key: `${record.ts}|${record.project}|${record.topic}|${recordIndex}`,
                    className: 'cm-recent-row',
                  },
                    h('span', { className: `cm-kind cm-kind-${kindClass(record.kind)}` }, kindText(record.kind) || '—'),
                    h('div', { className: 'cm-recent-main' },
                      h('div', { className: 'cm-recent-topic' }, record.topic),
                      h('div', { className: 'cm-recent-meta' }, `${projectName(record.project, t)} · ${formatDate(record.ts)}`),
                      renderUnclear(record, t('unclearPrefix'))
                    ),
                    h('div', { className: 'cm-scores' },
                      mentorScore(record),
                      scoreBlock(t('learner'), record.learner, null, 'learner')
                    )
                  );
                })
              ),
              items.length > RECENT_PAGE
                ? h('button', {
                    type: 'button',
                    className: 'cm-more-btn',
                    onClick: () => setExpanded(value => !value),
                  }, expanded ? t('collapse') : fill(t('showAllCount'), { count: items.length }))
                : null
            );
          };

          const renderChecks = (items) => {
            const list = Array.isArray(items) ? items : [];
            const visible = expanded ? list : list.slice(0, RECENT_PAGE);
            return h('section', { className: 'cm-card cm-recent cm-checks' },
              h('div', { className: 'cm-card-head' },
                h('div', null,
                  h('h2', { className: 'cm-h2' }, t('checksTitle')),
                  h('p', { className: 'cm-sub' }, t('checksSubtitle'))
                ),
                list.length > 0 ? h('span', { className: 'cm-count' }, String(list.length)) : null
              ),
              list.length === 0
                ? h('p', { className: 'cm-empty-line' }, t('checksEmpty'))
                : h('div', { className: 'cm-list' },
                    visible.map((record, recordIndex) => {
                      const hasReport = Boolean(record.reportPath)
                        && (!record.reportLinkStatus || record.reportLinkStatus === 'linked');
                      return h('article', {
                        key: `${record.ts}|${record.project}|${record.topic}|${recordIndex}`,
                        className: 'cm-recent-row cm-check-row',
                      },
                        h('span', { className: `cm-kind cm-kind-${kindClass(record.kind)}` }, kindText(record.kind) || '—'),
                        h('div', { className: 'cm-recent-main' },
                          h('div', { className: 'cm-recent-topic' }, record.topic),
                          h('div', { className: 'cm-recent-meta' }, `${projectName(record.project, t)} · ${formatDate(record.ts)}`),
                          renderUnclear(record, t('auditUnclearCodePrefix')),
                          h('div', { className: 'cm-check-actions' },
                                h('button', {
                                  type: 'button',
                                  className: 'cm-mini-btn',
                                  onClick: () => openAuditFromProgress({
                                    project: record.project,
                                    reportPath: hasReport ? record.reportPath : '',
                                    reportVersion: typeof record.reportVersion === 'string' ? record.reportVersion : '',
                                    reportLinkStatus: record.reportLinkStatus || (hasReport ? 'linked' : 'none'),
                                    reportLinkReason: record.reportLinkReason || '',
                                    topic: record.topic,
                                    date: record.ts,
                                  }),
                                }, h(Icon, { name: hasReport ? 'file' : 'folder', size: 12 }), h('span', null, t(hasReport ? 'openReport' : 'nextAuditHistory')))
                              )
                        ),
                        h('div', { className: 'cm-scores' }, mentorScore(record))
                      );
                    })
                  ),
              list.length > RECENT_PAGE
                ? h('button', {
                    type: 'button',
                    className: 'cm-more-btn',
                    onClick: () => setExpanded(value => !value),
                  }, expanded ? t('collapse') : fill(t('showAllCount'), { count: list.length }))
                : null
            );
          };

          const renderEmpty = () => {
            if (project !== '') {
              return h('section', { className: 'cm-card cm-empty' },
                h('span', { className: 'cm-empty-icon' }, h(Icon, { name: 'target', size: 24 })),
                h('h2', { className: 'cm-empty-title' }, t('emptyProjectTitle')),
                h('p', { className: 'cm-empty-text' }, t('emptyProjectText')),
                h('div', { className: 'cm-empty-actions' },
                  h('button', {
                    type: 'button',
                    className: 'cm-btn cm-btn-primary',
                    onClick: () => {
                      if (busyRef.current || loading || refreshing) return;
                      setAction(null);
                      load('');
                    },
                    disabled: loading || refreshing || anyBusy,
                  }, h(Icon, { name: 'refresh', size: 14 }), h('span', null, t('showAllProjects'))),
                  h('button', {
                    type: 'button',
                    className: 'cm-btn cm-btn-ghost',
                    onClick: onRefresh,
                    disabled: loading || refreshing || anyBusy,
                  }, h(Icon, { name: 'refresh', size: 14 }), h('span', null, t('refresh')))
                )
              );
            }
            return h('section', { className: 'cm-card cm-empty' },
              h('span', { className: 'cm-empty-icon' }, h(SidebarIcon, { size: 26 })),
              h('h2', { className: 'cm-empty-title' }, t('emptyTitle')),
              h('p', { className: 'cm-empty-text' }, t('emptyText')),
              h('div', { className: 'cm-empty-actions' },
                h('button', {
                  type: 'button',
                  className: 'cm-btn cm-btn-primary',
                  onClick: () => setTab('code'),
                }, h(Icon, { name: 'review', size: 14 }), h('span', null, t('startAudit'))),
                h('button', {
                  type: 'button',
                  className: 'cm-btn cm-btn-ghost',
                  onClick: () => runAction('prompt', t('promptStart')),
                  disabled: !canAct,
                }, h(Icon, { name: 'chat', size: 14 }), h('span', null, t('askChat')))
              ),
              h('p', { className: 'cm-empty-hint' }, t('openHint'))
            );
          };

          const renderProgress = () => {
            if (loading && !data) {
              return h('div', { className: 'cm-card cm-state cm-state-row', role: 'status' },
                h('span', { className: 'cm-spinner' }),
                h('p', { className: 'cm-state-text' }, t('loading'))
              );
            }
            if (error && !data) {
              return h('div', { className: 'cm-card cm-state', role: 'alert', 'aria-atomic': 'true' },
                h('span', { className: 'cm-state-icon' }, h(Icon, { name: 'alert', size: 22 })),
                h('h2', { className: 'cm-state-title' }, t('errorTitle')),
                h('p', { className: 'cm-state-text' }, t('errorText')),
                h('button', {
                  type: 'button',
                  className: 'cm-btn cm-btn-primary',
                  onClick: onRefresh,
                  disabled: loading || refreshing || anyBusy,
                }, t('retry'))
              );
            }
            const warning = data && data.recovery
              ? h('p', { className: 'cm-audit-warning', role: 'alert' }, t(recoveryMessage(data.recovery)))
              : null;
            if (!data || !data.hasData) return h(React.Fragment, null, warning, renderEmpty());
            const staleError = error && data
              ? h('div', { className: 'cm-card cm-state', role: 'alert' },
                  h('h2', { className: 'cm-state-title' }, t('errorTitle')),
                  h('p', { className: 'cm-state-text' }, t('errorText')),
                  h('button', {
                    type: 'button',
                    className: 'cm-btn cm-btn-primary',
                    onClick: onRefresh,
                    disabled: loading || refreshing || anyBusy,
                  }, t('retry')))
              : null;
            const due = studyItems(data.due);
            const weak = studyItems(data.weak);
            const studyEmpty = !due.length && !weak.length;
            const checks = (data.recent || []).filter(isCodeWorkRecord);
            const learning = (data.recent || []).filter(record => !isCodeWorkRecord(record));
            const nextIsCode = isCodeNext(data.next);
            const viewSwitch = h('div', { className: 'cm-tabs cm-view-tabs', role: 'group', 'aria-label': t('progressViewsLabel') },
              h('button', {
                type: 'button',
                className: cx('cm-tab', progressView === 'checks' && 'is-active'),
                'aria-pressed': progressView === 'checks',
                onClick: () => setProgressView('checks'),
              }, t('progressChecks')),
              h('button', {
                type: 'button',
                className: cx('cm-tab', progressView === 'learning' && 'is-active'),
                'aria-pressed': progressView === 'learning',
                onClick: () => setProgressView('learning'),
              }, t('progressLearning'))
            );
            const checksView = h(React.Fragment, null,
              nextIsCode && data.next.reason === 'limitations' ? renderNext() : null,
              checks.length ? renderKpis(checks, true) : null,
              checks.length ? h('div', { className: 'cm-grid cm-check-grid' },
                h(Chart, {
                  checks: true,
                  trend: checks.slice(0, 7).reverse().map(row => ({
                    ...row, learner: null, source: ratingSourceText(row.ratingSource), date: String(row.ts || '').slice(0, 10),
                  })),
                  t, formatDate, formatDateTime, formatScore,
                  projectLabel: value => projectName(value, t),
                }),
                renderChecks(checks)
              ) : renderChecks(checks),
              renderQuality()
            );
            const learningView = h(React.Fragment, null,
              nextIsCode ? null : renderNext(),
              renderKpis(learning),
              h('div', { className: cx('cm-grid', studyEmpty && 'cm-grid-compact') },
                h('div', { className: 'cm-col' },
                  h(Chart, {
                    trend: learning.slice(0, 7).reverse().map(row => ({ ...row, date: String(row.ts || '').slice(0, 10) })),
                    t,
                    formatDate,
                    formatDateTime,
                    formatScore,
                    projectLabel: value => projectName(value, t),
                  }),
                  learning.length ? renderRecent(learning) : null
                  ),
                  studyEmpty
                    ? h('details', { className: 'cm-card cm-study-empty' },
                        h('summary', null, t('dueEmpty') + ' ' + t('weakEmpty')),
                        renderDue(due), renderWeak(weak))
                    : h('div', { className: 'cm-col' },
                        renderDue(due),
                        weak.length ? renderWeak(weak) : null)
              )
            );
            return h(React.Fragment, null,
              staleError,
              warning,
              viewSwitch,
              progressView === 'checks' ? checksView : learningView
            );
          };

          const renderQuality = () => {
            const q = data && data.auditQuality;
            if (!q || typeof q !== 'object') return null;
            const filters = q.filters && typeof q.filters === 'object' ? q.filters : {};
            const normalizeFilterState = value => {
              const projectValue = typeof value.project === 'string' ? value.project : '';
              const executorValue = typeof value.executor === 'string' ? value.executor : '';
              const channelValue = typeof value.channel === 'string' ? value.channel : '';
              const modelValue = typeof value.model === 'string' ? value.model : '';
              const sourceValue = typeof value.source === 'string' ? value.source : '';
              return [projectValue, executorValue, channelValue, modelValue, sourceValue === 'default' ? '' : sourceValue].join('\u0000');
            };
            const acceptedQuality = normalizeFilterState(filters);
            const currentQuality = normalizeFilterState(quality);
            if (error) {
              return h('section', { className: 'cm-card cm-state cm-state-row', role: 'alert', 'data-quality-state': 'error' },
                h('span', { className: 'cm-state-icon' }, h(Icon, { name: 'alert', size: 18 })),
                h('p', { className: 'cm-state-text' }, t('errorText')),
                h('button', {
                  type: 'button',
                  className: 'cm-btn cm-btn-primary',
                  onClick: onRefresh,
                  disabled: loading || refreshing || anyBusy,
                }, t('retry')));
            }
            if (acceptedQuality !== currentQuality) {
              return h('section', { className: 'cm-card cm-state cm-state-row', role: 'status', 'data-quality-state': 'loading' },
                h('span', { className: 'cm-spinner' }),
                h('p', { className: 'cm-state-text' }, t('loading')));
            }
            const available = q.available && typeof q.available === 'object' ? q.available : {};
            const authors = Array.isArray(q.authors) ? q.authors : [];
            const recentAudits = Array.isArray(q.recentAudits) ? q.recentAudits : [];
            const audits = Number(q.audits) || 0;
            const count = Number(q.count) || 0;
            const unknownMode = filters.source === 'unknown';
            const values = Array.isArray(q.values) ? q.values : [];
            const hasAverage = !unknownMode && q.average !== null && q.average !== undefined && Number.isFinite(q.rounded);
            const noSelfActive = !quality.source || quality.source === 'default';
            const allAuthorsActive = !quality.executor && !quality.channel && !quality.model;
            const anyActive = Boolean(quality.project || quality.executor || quality.channel || quality.model
              || (quality.source && quality.source !== 'default'));
            const projectOptions = Array.isArray(data.projects) ? data.projects.slice() : [];
            if (quality.project && !projectOptions.includes(quality.project)) projectOptions.push(quality.project);
            const executorOptions = [];
            const addOption = (list, value) => { if (value && !list.includes(value)) list.push(value); };
            (Array.isArray(available.executors) ? available.executors : []).forEach(value => addOption(executorOptions, value));
            ['deepseek', 'codex', 'claude', 'gemini', 'other', 'unknown'].forEach(value => addOption(executorOptions, value));
            addOption(executorOptions, quality.executor);
            const channelOptions = [];
            (Array.isArray(available.channels) ? available.channels : []).forEach(value => addOption(channelOptions, value));
            ['plugin', 'dsh_chat', 'external', 'unknown'].forEach(value => addOption(channelOptions, value));
            addOption(channelOptions, quality.channel);
            const modelOptions = [];
            (Array.isArray(available.models) ? available.models : []).forEach(value => addOption(modelOptions, value));
            addOption(modelOptions, quality.model);
            const activeText = [];
            if (quality.project) activeText.push(fill(t('qualityActiveProject'), { value: projectName(quality.project, t) }));
            if (quality.executor) activeText.push(fill(t('qualityActiveAuthor'), { value: quality.executor === 'unknown' ? t('qualityAuthorUnknown') : executorText(quality.executor) }));
            if (quality.channel) activeText.push(fill(t('qualityActiveChannel'), { value: channelText(quality.channel) }));
            if (quality.model) activeText.push(fill(t('qualityActiveModel'), { value: quality.model }));
            if (quality.source && quality.source !== 'default') {
              const sourceLabelKey = quality.source === 'human' ? 'qualitySourceHuman'
                : quality.source === 'external_ai' ? 'qualitySourceExternalAi'
                  : quality.source === 'user_entered' ? 'qualitySourceUserEntered'
                    : quality.source === 'self' ? 'qualitySourceSelf'
                      : quality.source === 'unknown' ? 'qualitySourceUnknown' : 'qualityAllSources';
              activeText.push(fill(t('qualityActiveSource'), { value: t(sourceLabelKey) }));
            }
            const selectRow = (label, value, options, onChange, disabled) => h('label', { className: 'cm-quality-field' },
              h('span', null, label),
              h('select', {
                className: 'cm-select',
                value,
                disabled: Boolean(disabled),
                'aria-label': label,
                onChange: event => onChange(event.target.value),
              }, options.map(option => h('option', { key: option.value, value: option.value }, option.label)))
            );
            const chip = (key, label, active, onClick) => h('button', {
              key,
              type: 'button',
              className: cx('cm-quality-chip', active && 'is-active'),
              'aria-pressed': active,
              onClick,
            }, label);
            const stats = q;
            return h('details', { className: 'cm-card cm-quality-details' },
              h('summary', null, t('qualityTitle'), ' · ',
                hasAverage && count ? formatScore(q.rounded) + '/10 · ' : '',
                fill(t('qualityCounts'), { count: formatInt(count), audits: formatInt(audits) })),
              h('section', { className: 'cm-quality', 'aria-label': t('qualityTitle') },
              h('div', { className: 'cm-card-head' },
                h('div', null,
                  h('p', { className: 'cm-sub' }, noSelfActive ? t('qualitySubtitle') : t('qualitySourceNote'))
                ),
                anyActive
                  ? h('button', { type: 'button', className: 'cm-btn', onClick: () => updateQuality({ project: '', executor: '', channel: '', model: '', source: '' }) },
                      t('qualityReset'))
                  : null
              ),
              h('div', { className: 'cm-quality-chips' },
                chip('all-projects', t('qualityAllProjects'), !quality.project, () => updateQuality({ project: '' })),
                chip('all-authors', t('qualityAllAuthors'), allAuthorsActive, () => updateQuality({ executor: '', channel: '', model: '' })),
                chip('no-self', t('qualityNoSelf'), noSelfActive, () => updateQuality({ source: '' }))
              ),
              h('details', {
                className: 'cm-quality-filters',
                open: qualityOpen,
                onToggle: event => setQualityOpen(Boolean(event && event.currentTarget && event.currentTarget.open)),
              },
                h('summary', null, t('qualityFilters')),
                h('div', { className: 'cm-quality-fields' },
                  selectRow(t('qualityAllProjects'), quality.project, [{ value: '', label: t('qualityAllProjects') }].concat(projectOptions.map(name => ({ value: name, label: projectName(name, t) }))), value => updateQuality({ project: value })),
                  selectRow(t('qualityAuthor'), quality.executor, [{ value: '', label: t('qualityAllAuthors') }].concat(executorOptions.map(value => ({
                    value,
                    label: value === 'unknown' ? t('qualityAuthorUnknown') : executorText(value),
                  }))), value => updateQuality({ executor: value })),
                  selectRow(t('qualityChannel'), quality.channel, [{ value: '', label: t('qualityAllChannels') }].concat(channelOptions.map(value => ({ value, label: channelText(value) }))), value => updateQuality({ channel: value })),
                  selectRow(t('qualityModel'), quality.model, [{ value: '', label: t('qualityAllModels') }].concat(modelOptions.map(value => ({ value, label: value }))), value => updateQuality({ model: value })),
                  selectRow(t('qualitySource'), quality.source || 'default', [
                    { value: 'default', label: t('qualityNoSelf') },
                    { value: 'human', label: t('qualitySourceHuman') },
                    { value: 'external_ai', label: t('qualitySourceExternalAi') },
                    { value: 'user_entered', label: t('qualitySourceUserEntered') },
                    { value: 'self', label: t('qualitySourceSelf') },
                    { value: 'unknown', label: t('qualitySourceUnknown') },
                  ], value => updateQuality({ source: value === 'default' ? '' : value }))
                )
              ),
              activeText.length > 0
                ? h('p', { className: 'cm-note cm-quality-active' }, fill(t('qualityActiveFilters'), { filters: activeText.join('; ') }))
                : null,
              audits === 0
                ? h('p', { className: 'cm-note cm-quality-empty' }, t('qualityNoAudits'))
                : h(React.Fragment, null,
                    h('div', { className: 'cm-quality-headline' },
                      count === 0
                        ? h('span', { className: 'cm-quality-no-ratings' }, t('qualityNoRatings'))
                        : hasAverage
                          ? h('span', { className: 'cm-quality-average' },
                              formatScore(q.rounded),
                              h('span', { className: 'cm-quality-average-unit' }, '/10'))
                          : h('span', { className: 'cm-quality-average' }, '—'),
                      h('span', { className: 'cm-quality-author-scope' },
                        quality.executor
                          ? (quality.executor === 'unknown' ? t('qualityAuthorUnknown') : executorText(quality.executor))
                          : t('qualityAllAuthors')),
                      h('span', { className: 'cm-quality-counts' },
                        fill(t('qualityCounts'), { count: formatInt(count), audits: formatInt(audits) }),
                        noSelfActive ? ' · ' + t('ordinaryAverage') : null)
                    ),
                    unknownMode && count > 0
                      ? h('p', { className: 'cm-note cm-audit-warn' },
                          `${t('qualitySourceUnknownNote')} ${values.map(value => formatScore(value)).join(', ')}`)
                      : h('p', { className: 'cm-note cm-quality-compare-note' }, t('qualityCompareNote')),
                    count === 0 && audits > 0 && noSelfActive && Number(q.selfCount) > 0
                      ? h('div', { className: 'cm-result-actions' },
                          h('button', { type: 'button', className: 'cm-btn', onClick: () => updateQuality({ source: 'self' }) },
                            fill(t('qualityShowSelf'), {}) + ` (${formatInt(q.selfCount)})`))
                      : null,
                    h('p', { className: 'cm-note' },
                      `${fill(t('qualityUnscored'), { count: formatInt(stats.unscored) })} · ` +
                      `${fill(t('qualitySelfCount'), { count: formatInt(stats.selfCount) })}`),
                    authors.length > 0
                      ? h('div', { className: 'cm-quality-authors' },
                          h('h3', { className: 'cm-quality-subtitle' }, t('qualityAuthorsTitle')),
                          authors.map(author => h('div', { key: author.executor, className: 'cm-quality-author-row' },
                            h('span', { className: 'cm-quality-author-name' },
                              author.executor === 'unknown' ? t('qualityAuthorUnknown') : executorText(author.executor)),
                            h('span', { className: 'cm-quality-author-score' },
                              unknownMode
                                ? (Array.isArray(author.values) && author.values.length > 0
                                    ? author.values.map(value => formatScore(value)).join(', ')
                                    : '—')
                                : (author.count > 0 && author.rounded !== null && author.rounded !== undefined
                                    ? `${formatScore(author.rounded)}/10`
                                    : t('qualityNoRatings'))),
                            h('span', { className: 'cm-quality-author-counts' },
                              fill(t('qualityCounts'), { count: formatInt(author.count), audits: formatInt(author.audits) }))
                          ))
                        )
                      : null,
                    recentAudits.length > 0
                      ? h('details', { className: 'cm-quality-recent' },
                          h('summary', { className: 'cm-quality-subtitle' }, t('qualityRecentTitle') + ' (' + formatInt(recentAudits.length) + ')'),
                          recentAudits.map(audit => h('div', { key: audit.id, className: 'cm-quality-recent-row' },
                            h('span', { className: 'cm-quality-recent-main' },
                              h('span', { className: 'cm-quality-recent-topic' }, audit.topic || '—'),
                              h('span', { className: 'cm-quality-recent-meta' },
                                `${projectName(audit.project, t)} · ${executorText(audit.executor)}`)),
                            h('span', { className: 'cm-quality-recent-score' },
                              audit.hasScore
                                ? `${formatScore(audit.mentor)}/10 · ${ratingSourceText(audit.ratingSource) || ''}`
                                : t('qualityNoRatings'))
                          ))
                        )
                      : null
                  )
            ));
          };

          const shell = content => h('div', { className: 'cm-root' },
            h('div', { className: 'cm-shell' },
              header(),
              content
            )
          );

          const openChat = () => runAction('open');
          const chatAvailable = Boolean(data && data.workspacePath) && !anyBusy;

          const codePagePanel = h('div', {
            key: 'page-code',
            role: 'tabpanel',
            id: pagePanelId(0),
            'aria-labelledby': pageTabId(0),
            hidden: tab !== 'code',
            style: { display: tab === 'code' ? 'block' : 'none' },
          },
            h(Workbench, { openChat, chatAvailable, onBusyChange: setWorkBusy, workspaceItems })
          );
          const progressPagePanel = h('div', {
            key: 'page-progress',
            role: 'tabpanel',
            id: pagePanelId(1),
            'aria-labelledby': pageTabId(1),
            hidden: tab !== 'progress',
            style: { display: tab === 'progress' ? 'block' : 'none' },
          },
            renderAction(),
            renderRefreshError(),
            renderProgress()
          );
          return shell(h(React.Fragment, null,
            tab === 'progress' ? progressPagePanel : codePagePanel,
            tab === 'progress' ? codePagePanel : progressPagePanel
          ));
        }

        ctx.effect(() => {
          const style = document.createElement('style');
          style.id = 'dsh-code-mentor-style';
          style.textContent = CSS;
          document.head.appendChild(style);
          return () => {
            style.remove();
          };
        }, 'code-mentor: styles');

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, Page));

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 40,
          locale: NS,
          label: () => t('nav'),
        }, SidebarButton));
      },
    };
  },
});
