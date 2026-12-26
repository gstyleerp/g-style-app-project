export const API_ERRORS = {
  CONFIG_ERROR: {
    code: "CONFIG_ERROR",
    message: "Не задан адрес API (VITE_API_URL).",
  },
  NETWORK_ERROR: {
    code: "NETWORK_ERROR",
    message: "Ошибка сети. Проверьте подключение и повторите попытку.",
    timeoutMessage: "Время ожидания ответа сервера истекло.",
  },
  INVALID_RESPONSE: {
    code: "INVALID_RESPONSE",
    message: "Сервер вернул некорректный ответ.",
    formatMessage: "Сервер вернул ответ в неожиданном формате.",
  },
  UNAUTHORIZED: {
    code: "UNAUTHORIZED",
    message: "Нет доступа. Проверьте ключ.",
  },
} as const;

export const ERROR_MESSAGES = {
  REQUIRED: "Заполните поле",
  SELECT_OPTION: "Выберите значение из списка",
  UNKNOWN_ERROR: "Неизвестная ошибка.",

  // Авторизация
  INVALID_ACCESS_TOKEN: "Ключ должен содержать 64 символа",
  CLIPBOARD_READ_FAILED: "Не удалось прочитать буфер. Вставьте ключ вручную.",

  // Хранилище и справочники
  STORAGE_UNAVAILABLE: "Хранилище недоступно. Проверьте настройки браузера.",
  CACHE_CLEAR_FAILED: "Не удалось очистить кеш справочников.",
  DIRECTORIES_INCOMPLETE: "Не все справочники загрузились. Попробуйте ещё раз.",
  DIRECTORIES_LOAD_FAILED: "Не удалось загрузить справочники. Попробуйте ещё раз.",

  // Работы
  VEHICLE_REQUIRED: "Укажите автомобиль",
  MODEL_REQUIRED: "Выберите марку и модель",
  WORK_REQUIRED: "Выберите работу",
  INVALID_WORK_PRICE: "Укажите стоимость",
  INVALID_VIN: "VIN должен состоять из 6 латинских букв или цифр",
  GROUP_REQUIRED: "Выберите группу работ",
  WASH_REQUIRED: "Выберите работу для мойки или сотрудника",
  COMMENT_LIMIT: "Максимум 500 символов",

  // Аванс
  INVALID_CASH: "Укажите корректную сумму",
  CURRENCY_REQUIRED: "Выберите валюту",
  ADVANCE_REQUIRED: "Укажите денежный или материальный аванс",
  INVALID_MONEY_ADVANCE: "Укажите сумму и валюту",

  // Материалы
  MATERIAL_REQUIRED: "Выберите материал",
  INVALID_QUANTITY: "Укажите количество",
  NR_REQUIRED: "Выберите NR",
  INVALID_MATERIALS: "Проверьте заполнение материалов",
} as const;
