// Opt-in. Each slot holds one approved sample JPEG, never a project or user upload.
export function previewArchive(pool){
 let ready;
 async function ensure(){
  ready??=pool.query(`create table if not exists em_preview_v1(
    template_id text references templates(id) on delete cascade,
    compact boolean not null, revision bigint not null,
    jpeg bytea not null check(octet_length(jpeg) between 1 and 900000),
    generated_at timestamptz not null default clock_timestamp(),
    primary key(template_id,compact))`).catch(e=>{ready=null;throw e});
  await ready;
 }
 return {
  async read({id,v},compact){
   await ensure();
   const {rows}=await pool.query('select jpeg from em_preview_v1 where template_id=$1 and compact=$2 and revision=$3',[id,compact,v]);
   return rows[0]?.jpeg;
  },
  async write({id,v},compact,buf){
   await ensure();
   await pool.query(`insert into em_preview_v1(template_id,compact,revision,jpeg)
    select id,$2::boolean,$3::bigint,$4::bytea from templates
    where id=$1 and status='approved' and floor(extract(epoch from updated_at)*1000)=$3::bigint
    on conflict(template_id,compact) do update set revision=excluded.revision,
    jpeg=excluded.jpeg,generated_at=clock_timestamp()`,[id,compact,v,buf]);
   // With a single renderer, at most 64 retained JPEGs (57.6 MB of payload).
   await pool.query(`delete from em_preview_v1 where (template_id,compact) in
    (select template_id,compact from em_preview_v1 order by generated_at desc offset 64)`);
  }
 };
}
