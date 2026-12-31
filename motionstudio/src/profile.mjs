// Public account only. Reject post URLs, query strings and unrelated hosts.
export function profileURL(input='edit.minute'){
 const handle=String(input||'').trim().replace(/^https:\/\/(?:www\.)?instagram\.com\//i,'').replace(/\/$/,'').replace(/^@/,'');
 if(!/^[a-z0-9_](?:[a-z0-9._]{0,28}[a-z0-9_])?$/i.test(handle)||handle.includes('..')||/^(p|reels?|stories|accounts|explore|direct|tv)$/i.test(handle))return '';
 return 'https://www.instagram.com/'+handle+'/';
}
export const instagram=profileURL(import.meta.env?.VITE_INSTAGRAM_HANDLE);
