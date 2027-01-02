import {optOutKey} from '../cloudflareWeb';
import {useState} from 'react';
import {Link} from 'react-router-dom';
const contact=import.meta.env.VITE_PRIVACY_EMAIL;
export function About(){return <main className="prose"><h1>About EditMinute</h1><p>EditMinute (Edit Minute) is a browser-based photo and video editor. Choose a reel template to work with an existing timeline, or start with a blank project. Your browser stores local projects, so use the same browser profile when you return.</p><p><Link to="/studio">Video editor</Link> · <Link to="/photo">Photo editor</Link> · <Link to="/compatibility">Check media support</Link> · <a href="/notices.txt">Software notices</a></p></main>}
export function Privacy(){
 const [skipCF,setSkipCF]=useState(()=>{try{return localStorage.getItem(optOutKey)==='yes'}catch{return true}});
 function changeCF(e){
  try{
   const off=e.target.checked;
   if(off)localStorage.setItem(optOutKey,'yes');else localStorage.removeItem(optOutKey);
   setSkipCF(off);
   setMessage('Preference saved for future page loads.');
  }catch{setMessage('Browser storage unavailable.')}
 }
 const [diag,setDiag]=useState(()=>{try{return localStorage.getItem('ms_diagnostics')==='on'&&!navigator.globalPrivacyControl&&navigator.doNotTrack!=='1'}catch{return false}});
 const [site,setSite]=useState(()=>{try{return localStorage.getItem('em_stats')==='yes'}catch{return false}});
 function siteChange(e){
  try{
   const yes=e.target.checked;
   if(yes)localStorage.setItem('em_stats','yes');
   else{localStorage.removeItem('em_stats');localStorage.removeItem('em_site_id')}
   setSite(yes);setMessage(yes?'Site counting starts on your next load or export.':'Website counting off.');
  }catch{setMessage('Browser storage unavailable.')}
 }
 const [allowed,setAllowed]=useState(()=>{try{return localStorage.getItem('ms_analytics')==='yes'}catch{return false}});
 const [message,setMessage]=useState('');
 function change(e){
  try{const enabled=e.target.checked;
   if(enabled)localStorage.setItem('ms_analytics','yes');
   else{localStorage.removeItem('ms_analytics');localStorage.removeItem('ms_visitor')}
   setAllowed(enabled);setMessage(enabled?'Optional counting enabled.':'Counting off. Local visitor ID removed.');
  }catch{setMessage('Browser storage is blocked. Preference could not be saved.')}
 }
 return <main className="prose"><h1>Privacy and local data</h1>
 <h2>Photos, videos and projects</h2><p>Ordinary edits and export run in this browser. Wishlist template IDs are stored in this browser until you remove them or clear site data. Saved projects, media, thumbnails, recovery copies and templates can remain here after you close the tab. Other people using this browser profile may see them. Export finished videos or photos and keep original media independently before clearing site data. Clearing site data can permanently remove projects, preferences and sign-in information. Downloads stay on your device.</p>
 <p><Link to="/studio">Manage video projects</Link> · <Link to="/photo">Manage photo projects</Link></p>
 <p>To speed up playback, this browser can reuse up to 24 public template preview images for seven days. Older images are removed during cache maintenance. Signed-in staff can also pin published previews without a time limit. Pins stay on this browser until unpinned, cleared, evicted or invalidated by a catalog update. This cache is separate from your projects.</p>
 <h2>Network requests</h2><p>The site and API hosts, database provider, media servers and optional model or codec download providers help deliver the service. Opening external previews or loading remote media can contact their hosts, including Instagram or YouTube. Those services can receive your IP address and browser information and may use their own cookies. Hosting providers may keep request logs.</p>
 <h2>Online search</h2><p>Online sticker queries go to Iconify as you type. Online audio searches go to Openverse when submitted. Sticker and audio providers including jsDelivr, Freesound and Wikimedia receive network requests for previews or imports, including your IP address. Search terms stay separate from your project files. Recent sticker choices and favourites stay in this browser.</p>
 <h2>Public traffic</h2>
 <p>Cloudflare Web Analytics measures aggregate visits, public page loads and performance without analytics cookies. Cloudflare receives network and browser information such as your IP address, page path and referrer when available. This service runs independently of the optional EditMinute counters below. We skip it when your browser sends Global Privacy Control or Do Not Track.</p>
 <label className="privacy-choice"><input type="checkbox" checked={skipCF} onChange={changeCF}/> Skip Cloudflare Web Analytics on future loads in this browser</label>
 <h2>Website statistics</h2>
 <p>With permission, we send a separate random browser ID, site loads (home or other), referring site group and completed photo or video export counts to our API. No media or full links are included. We keep daily counts for 90 days and run cleanup daily. Turning this off removes the local ID and stops future counting. Global Privacy Control and Do Not Track override this choice.</p>
 <label className="privacy-choice"><input type="checkbox" checked={site} onChange={siteChange}/> Allow optional website and export counting</label>
 <h2>Template statistics</h2><p>When enabled, opening a template can send its ID and a random browser identifier to the API. The operator can enable deletion of view counts and identifiers older than 90 days. Turning this off stops future counting here. Previous server records remain until cleanup. Global Privacy Control and Do Not Track override this setting.</p>
 <label className="privacy-choice"><input type="checkbox" checked={allowed} onChange={change}/> Allow optional template visit counting</label><p role="status">{message}</p>
 <h2>Recording and publishing</h2><p>Voice recording uses microphone permission. You can revoke it in browser settings. Signed-in creators and administrators submit account details, template content, metadata and uploaded library assets to configured services. Approved templates are delivered to browsers for rendering, so technical inspection can still recover their timeline. Redistribution of templates without permission is not allowed. Account and publication records can remain until removed by the operator. Sign-in tokens and unpublished draft lists use tab storage. Sign out and close the tab on a shared device. Draft lists stay in the tab for the same account until you close it.</p>
 <h2>Diagnostics and feedback</h2><p>Automatic error reports are off by default. When enabled, the app reports an error category and page area without your files, project name or raw error text. We respect Global Privacy Control and Do Not Track. Our API separately counts server failures. Feedback includes your message. Admins can review up to 30 days of reports. Older records are cleared on subsequent reporting activity.</p>
 <label><input type="checkbox" checked={diag} disabled={!!navigator.globalPrivacyControl||navigator.doNotTrack==='1'} onChange={e=>{try{localStorage.setItem('ms_diagnostics',e.target.checked?'on':'off');setDiag(e.target.checked)}catch{setMessage('Could not save preference.')}}}/> Share error categories</label>
 <h2>Contact</h2>{contact?<p>For access, correction, deletion or copyright requests, contact <a href={'mailto:'+contact}>{contact}</a>. Include the project or template identifier. Never send passwords.</p>:<p>The operator has not configured a privacy contact for this preview.</p>}
 </main>
}
export function Terms(){return <main className="prose"><h1>Terms of use</h1><p>Use media, music and likenesses you have permission to edit and share. Check any restrictions on commercial or public use before publishing. Keep account credentials private and respect access controls.</p><p>Keep independent copies of your source media and finished videos. Public template JSON downloads are not offered. Browser storage, supported codecs, rendering quality and service availability vary across devices. Review exports before distributing them.</p><p>For content removal or account questions see <Link to="/privacy">Privacy and contact</Link>.</p></main>}
