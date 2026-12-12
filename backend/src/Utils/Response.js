/**
 * Application error with a stable code that is safe to return to clients.
 */
class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

function Response_json(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function Response_success(data) {
  return Response_json({ success: true, data: data, error: null });
}

function Response_failure(code, message) {
  return Response_json({
    success: false,
    data: null,
    error: { code: code, message: message }
  });
}

function Response_fromError(error) {
  if (error instanceof ApiError) {
    return Response_failure(error.code, error.message);
  }
  console.error(error && error.name);
  return Response_failure('INTERNAL_ERROR', 'Internal server error');
}
