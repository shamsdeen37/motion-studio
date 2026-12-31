// Generate identical metadata in the initial HTML and after client navigation.
export function siteIdentity(origin){
 const url=new URL('/',origin).href;
 return {
  '@context':'https://schema.org',
  '@type':'WebSite',
  '@id':url+'#website',
  name:'EditMinute',
  alternateName:['Edit Minute',new URL(url).hostname],
  url,
  inLanguage:'en',
  description:'Create reels from templates, edit videos and make photo collages in your browser.'
 };
}
