import {Film,Image as Photo} from 'lucide-react';
export default function WorkspaceHero({photo=false,children}){
 const Icon=photo?Photo:Film;
 return <header className={'work-hero '+(photo?'photo-home':'video-home')}>
 <div><h1><Icon size={25}/>{photo?'Photo':'Video'} editor</h1>
 <p>{photo?'Crop, adjust colour and layer your photos.':'Trim clips, sync the beat and build your timeline.'}</p>{children}</div>
 <div className="work-art" aria-hidden="true">{(photo?[0,0]:[1,2,5]).map((n,i)=><img key={i} src={import.meta.env.BASE_URL+'brand/sample'+n+'.jpg'} alt=""/>)}</div></header>
}
