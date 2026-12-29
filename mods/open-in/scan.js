// osascript -l JavaScript scan.js <图标目录> <bundle id>…
// 输出已安装的 App：[{ id, name, icon }]，并把缺少的图标存成 PNG。
ObjC.import("AppKit");

function savePng(icon, file) {
  const px = 64;
  const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
    null, px, px, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0);
  $.NSGraphicsContext.saveGraphicsState;
  $.NSGraphicsContext.setCurrentContext($.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep));
  icon.drawInRect($.NSMakeRect(0, 0, px, px));
  $.NSGraphicsContext.restoreGraphicsState;
  return rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({})).writeToFileAtomically(file, true);
}

function run([dir, ...ids]) {
  const ws = $.NSWorkspace.sharedWorkspace, files = $.NSFileManager.defaultManager;
  files.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(dir, true, $(), null);
  const found = [];
  for (const id of ids) {
    const url = ws.URLForApplicationWithBundleIdentifier(id);
    if (url.isNil()) continue;
    const path = ObjC.unwrap(url.path), file = `${dir}/${id}.png`;
    const icon = files.fileExistsAtPath(file) || savePng(ws.iconForFile(path), file);
    found.push({ id, name: path.split("/").pop().replace(/\.app$/, ""), icon: Boolean(icon) });
  }
  return JSON.stringify(found);
}
