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
