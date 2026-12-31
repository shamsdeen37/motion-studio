import {Link} from 'react-router-dom';
import {guideTitle,guideIntro,steps,related} from '../reelGuide.mjs';
export default function ReelGuide(){
 return <article className="prose">
  <h1>{guideTitle}</h1><p>{guideIntro}</p>
  <Link className="btn" to={related[0][0]}>{related[0][1]}</Link>
  {steps.map(([heading,body],i)=><section key={heading}><h2>{i+1}. {heading}</h2><p>{body}</p></section>)}
  <nav aria-label="Related tools">{related.slice(1).map(([path,label])=><p key={path}><Link to={path}>{label}</Link></p>)}</nav>
 </article>
}
