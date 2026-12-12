/**
 * Web App entry points. Keep minimal: all logic lives in Router and Controllers.
 */
function doGet(e) {
  return Router_handleGet(e);
}

function doPost(e) {
  return Router_handlePost(e);
}
