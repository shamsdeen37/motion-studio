// One project edit keeps detach and mute together for undo/redo.
export function clipVolume(layer, value) {
    if (value === 0 && (layer.volume ?? 1)>0) layer.restoreVolume=layer.volume??1;
    layer.volume=value;
}
export function detachClip(project,index,source) {
    const video=project.imageLayers[index];
    const list=project.audioClips??=[];
    const {start,end,offset=0,speed=1,fadeIn=0,fadeOut=0}=video;
    list.push({...source,start,end,offset,speed,fadeIn,fadeOut,
        volume:video.volume||video.restoreVolume||1});
    clipVolume(video,0);
    return list.length-1;
}
