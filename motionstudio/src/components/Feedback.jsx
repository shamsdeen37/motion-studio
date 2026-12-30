import {useRef,useState} from 'react';
import {MessageSquare} from 'lucide-react';
import {submit} from '../reports';
export default function Feedback(){
 const ref=useRef(null),[note,setNote]=useState(''),[status,set]=useState('');
 async function send(e){
  e.preventDefault();set('Sending…');
  try{await submit('feedback',note.trim());setNote('');set('Thank you. Your feedback was sent.')}
  catch(e){set(e.message==='Slow down'?'Please wait a minute before trying again.':'Could not send. Your draft is still here. Try again.')}
 }
 return <><button className="ms-feedback" onClick={()=>{if(status!=='Sending…')set('');ref.current.showModal()}}><MessageSquare size={17}/>Feedback</button>
 <dialog ref={ref} className="ms-report" aria-label="Send feedback"><form onSubmit={send}>
 <h2>Send feedback</h2><p>What happened? What would you like to improve?</p>
 <textarea autoFocus required aria-label="Feedback message" maxLength={700} rows={5} value={note} disabled={status==='Sending…'} onChange={e=>{setNote(e.target.value);set('')}}/>
 <small>{note.length}/700 · Your message and page category go to the admin team. Leave out passwords and personal details.</small>
 <p role="status">{status}</p><div><button type="button" className="btn ghost" onClick={()=>ref.current.close()}>Close</button>
 <button className="btn" disabled={note.trim().length<3||status==='Sending…'}>Send</button></div></form></dialog></>;
}
