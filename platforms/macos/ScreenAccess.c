// Call TCC from the signed application itself, without reading any pixels.
#define NAPI_VERSION 8
#include <node_api.h>
#include <CoreGraphics/CoreGraphics.h>

static napi_value request(napi_env env, napi_callback_info info) {
  napi_value allowed;
  napi_get_boolean(env, CGRequestScreenCaptureAccess(), &allowed);
  return allowed;
}

NAPI_MODULE_INIT() {
  napi_value fn;
  napi_create_function(env, "requestScreen", NAPI_AUTO_LENGTH, request, NULL, &fn);
  return fn;
}
