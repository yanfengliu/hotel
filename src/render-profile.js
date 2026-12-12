// Some desktops expose WebGL 2 through a CPU rasterizer. Resolving a
// multisampled HDR buffer and filtering a cubemap there can stall input for
// seconds. Choose the budget from the actual GL device, even in headless use.
export function softwareWebGL(renderer) {
  const gl=renderer.getContext?.();
  if(!gl)return false;
  const info=gl.getExtension('WEBGL_debug_renderer_info');
  const device=gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER);
  return /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(device);
}
