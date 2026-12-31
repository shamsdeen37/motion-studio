// Every new asset copied from public/ must be approved here.
export function isPublicAsset(relativePath) {
 const path=relativePath.replaceAll('\\','/');
 return /^(?:_headers|notices\.txt|favicon\.(?:svg|ico)|icon-(?:32|192|512)\.png|brand\/(?:sample[0-5]\.jpg|subject[0-2]\.png))$/.test(path);
}
