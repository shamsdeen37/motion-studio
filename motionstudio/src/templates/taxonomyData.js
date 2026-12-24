// Built-in categories, festivals and tags. Edit these lists here; no database step needed.
const id = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const rows = (s) => s.split(',').map(x => x.trim().split('|'));
const entries = (groups, colors) => Object.entries(groups).flatMap(([group, s]) =>
  rows(s).map(([en, ta]) => ({ id: id(en), group, label: { en, ta: ta || en }, colors })));

const festivals = entries({
  'India': 'Diwali|தீபாவளி,Pongal|பொங்கல்,Holi|ஹோலி,Navratri|நவராத்திரி,Dussehra,Durga Puja,Ganesh Chaturthi|விநாயகர் சதுர்த்தி,Janmashtami|கிருஷ்ண ஜெயந்தி,Raksha Bandhan,Karva Chauth,Onam|ஓணம்,Vishu,Ugadi,Gudi Padwa,Baisakhi,Lohri,Makar Sankranti,Chhath Puja,Bhai Dooj,Ram Navami,Hanuman Jayanti,Maha Shivaratri,Karthigai Deepam|கார்த்திகை தீபம்,Thaipusam|தைப்பூசம்,Tamil New Year|தமிழ் புத்தாண்டு,Ayudha Puja|ஆயுத பூஜை,Vinayagar Chaturthi,Aadi Perukku|ஆடிப்பெருக்கு,Bihu,Rath Yatra,Teej,Guru Nanak Jayanti,Mahavir Jayanti,Buddha Purnima,Vasant Panchami,Varalakshmi Vratam',
  'Islamic': 'Ramzan|ரமலான்,Eid al-Fitr|ஈகைத் திருநாள்,Bakrid|பக்ரீத்,Muharram,Milad-un-Nabi,Shab-e-Barat',
  'Christian': 'Christmas|கிறிஸ்துமஸ்,Good Friday,Easter,Epiphany,All Saints Day,Velankanni Festival',
  'India national days': 'Republic Day|குடியரசு தினம்,Independence Day|சுதந்திர தினம்,Gandhi Jayanti,Ambedkar Jayanti,Teachers Day,Childrens Day,National Youth Day,Army Day,Kargil Vijay Diwas,Engineers Day',
  'World days': 'New Year|புத்தாண்டு,Valentines Day,Womens Day|மகளிர் தினம்,Mothers Day,Fathers Day,Friendship Day|நண்பர்கள் தினம்,Labour Day,Earth Day,Environment Day,Yoga Day,Doctors Day,Nurses Day,Mens Day,Daughters Day,Grandparents Day,Music Day,Photography Day,Halloween,Thanksgiving,Black Friday',
  'Asia': 'Lunar New Year,Mid-Autumn Festival,Dragon Boat Festival,Vesak,Songkran,Loy Krathong,Hanami,Obon,Chuseok,Seollal,Tet,Nyepi,Galungan,Hari Raya,Nowruz,Dashain,Tihar',
  'Europe': 'Oktoberfest,St Patricks Day,Venice Carnival,La Tomatina,San Fermin,Bastille Day,Guy Fawkes Night,Midsummer,Kings Day,Hogmanay',
  'Americas': 'Rio Carnival,Day of the Dead,Mardi Gras,US Independence Day,Cinco de Mayo,Canada Day,Inti Raymi,Junkanoo',
  'Africa and Middle East': 'Kwanzaa,Timkat,Enkutatash,Homowo,Sham el-Nessim,Hanukkah,Passover,Rosh Hashanah,Purim,UAE National Day,Saudi National Day',
}, ['#f59e0b', '#db2777']);

// "Name: sub / sub / sub"
const CATS = {
  'Popular': ['Trending: Viral reels / Beat sync / Slow motion / Transitions / Lyrical / Meme / Before and after / 3D zoom', 'Festival wishes: Greeting / Countdown / Family / Business offer', 'Status: WhatsApp / Good morning / Good night / Quotes / Motivation'],
  'Celebrations': ['Birthday: Kids / First birthday / Friend / Love / Husband / Wife / Mom / Dad / Sister / Brother / Boss / Milestone', 'Wedding: Invitation / Engagement / Haldi / Mehendi / Sangeet / Reception / Save the date / Anniversary', 'Baby: Baby shower / Naming ceremony / Monthly photos / Ear piercing', 'Invitation: Housewarming / Temple function / Party / Puberty ceremony / Retirement', 'Memorial: Remembrance / Death anniversary'],
  'Relationships': ['Love: Proposal / Romantic / Long distance / Heartbreak', 'Friendship: Best friends / School memories / College / Farewell / Reunion', 'Family: Parents / Siblings / Grandparents / Couple'],
  'Lifestyle': ['Attitude: Boys / Girls / Mass / Swag', 'Fitness: Gym / Transformation / Yoga / Running', 'Travel: Road trip / Beach / Hills / Vlog', 'Fashion: Outfit / Saree / Traditional / Makeup', 'Food: Recipe / Restaurant / Street food', 'Vehicles: Bike / Car', 'Pets: Dog / Cat'],
  'Work and business': ['Business: Sale offer / Product launch / Shop opening / Real estate / Salon / Hiring', 'Education: Results / Admission / Graduation / Achievement', 'Events: Concert / Sports / Conference / Political meet / Cultural program'],
  'Culture': ['Devotional: Murugan / Shiva / Vinayagar / Perumal / Amman / Jesus / Islamic', 'Cinema style: Mass entry / Retro / Trailer / Poster', 'Sports: Cricket / Football / Kabaddi / Chess'],
};
const categories = Object.entries(CATS).flatMap(([group, list]) => list.map(line => {
  const [en, subs] = line.split(': ');
  return { id: id(en), group, label: { en, ta: en }, colors: ['#6366f1', '#0ea5e9'], subs: subs.split(' / ') };
}));
const tags = ['trending', 'viral', 'reels', 'status', 'love', 'family', 'friends', 'mass', 'emotional', 'cute', 'funny', 'devotional', 'tamil', 'hindi', 'english', 'telugu', 'malayalam', 'kannada', 'slow motion', 'beat sync', 'cinematic', 'retro', 'neon', 'minimal', 'one photo', 'multi photo', 'wishes', 'invitation'];


const merge = (saved = [], built) => [
  ...saved.map(x => ({ ...built.find(b => b.id === x.id), ...x })),
  ...built.filter(b => !saved.some(x => x.id === b.id)),
];

/** Saved (database) entries win; built-in ones fill in the rest. */
export const withDefaults = (t) => t && ({
  ...t, categories: merge(t.categories, categories), festivals: merge(t.festivals, festivals),
  tags: [...new Set([...(t.tags ?? []), ...tags])],
});
