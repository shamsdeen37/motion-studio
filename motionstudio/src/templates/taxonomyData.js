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


// ---- extended lists: add names to any line
const more = (target, groups, make) => Object.entries(groups).forEach(([group, s]) => s.split(',').forEach(n => {
  const en = n.trim(), key = id(en);
  if (key && !target.some(x => x.id === key)) target.push({ id: key, group, label: { en, ta: en }, ...make() });
}));

more(festivals, {
  'India: north and west': 'Hariyali Teej,Hartalika Teej,Ahoi Ashtami,Dhanteras,Naraka Chaturdasi,Govardhan Puja,Tulsi Vivah,Dev Deepawali,Sharad Purnima,Guru Purnima,Nag Panchami,Akshaya Tritiya,Hola Mohalla,Gurpurab,Kumbh Mela,Pushkar Fair,Gangaur,Sinjara,Phulera Dooj,Sheetala Ashtami,Sakat Chauth,Mauni Amavasya,Basoda,Navroz,Gujarati New Year,Maharashtra Day,Gujarat Day,Shigmo',
  'India: south': 'Bhogi,Mattu Pongal,Kaanum Pongal,Panguni Uthiram,Chithirai Thiruvizha,Vaikasi Visakam,Aadi Amavasai,Aadi Krithigai,Skanda Sashti,Soorasamharam,Vaikunta Ekadasi,Maha Sivarathiri,Navarathiri Golu,Saraswati Puja,Vijayadasami,Thrissur Pooram,Attukal Pongala,Mysuru Dasara,Karaga,Bonalu,Bathukamma,Sammakka Jatara,Kambala',
  'India: east and north east': 'Kali Puja,Jagaddhatri Puja,Lakshmi Puja,Poila Boishakh,Pana Sankranti,Raja Parba,Nuakhai,Hornbill Festival,Losar,Wangala,Ningol Chakouba,Yaoshang,Chapchar Kut,Kharchi Puja,Ambubachi Mela,Sarhul,Karam Puja',
  'Islamic and Christian': 'Ramadan Iftar,Laylat al-Qadr,Hajj,Islamic New Year,Ashura,Isra and Miraj,Christmas Eve,Palm Sunday,Maundy Thursday,Ash Wednesday,Lent,Pentecost,Advent,St Antony Feast,St Thomas Day,Assumption Feast,Orthodox Christmas,New Years Eve',
  'India observances': 'Army Day,Navy Day,Air Force Day,Police Commemoration Day,Constitution Day,National Unity Day,National Science Day,National Sports Day,Farmers Day,National Voters Day,Hindi Diwas,Kamarajar Jayanti,Bharathiyar Day,Netaji Jayanti,Shivaji Jayanti,Kalam Jayanti,Martyrs Day',
  'World observances': 'World Cancer Day,World Water Day,World Health Day,World Book Day,World Poetry Day,World Theatre Day,World Dance Day,World Family Day,World Laughter Day,No Tobacco Day,Blood Donor Day,Population Day,Brothers Day,Siblings Day,Parents Day,Youth Day,Senior Citizens Day,Literacy Day,Peace Day,Tourism Day,Heart Day,Coffee Day,Animal Day,Post Day,Mental Health Day,Food Day,Students Day,Toilet Day,Television Day,AIDS Day,Disability Day,Volunteer Day,Human Rights Day,Girl Child Day,Kindness Day,Chocolate Day,Rose Day,Propose Day,Teddy Day,Promise Day,Hug Day,Kiss Day,April Fools Day,Sisters Day,Boyfriend Day,Girlfriend Day,Singles Day,Emoji Day,Pi Day,Star Wars Day',
  'East and south east Asia': 'Lantern Festival,Qingming,Qixi,Double Ninth,Tanabata,Golden Week,Shichi-Go-San,Coming of Age Day,Sapporo Snow Festival,Gion Matsuri,Boryeong Mud Festival,Buddhas Birthday,Thingyan,Bun Pi Mai,Khmer New Year,Pchum Ben,Water Festival,Ati-Atihan,Sinulog,Ramadan Bazaar,Gawai Dayak,Kaamatan,Vesak Lantern,Ghost Festival,Naadam',
  'South and west Asia': 'Esala Perahera,Sinhala New Year,Indra Jatra,Gai Jatra,Pahela Baishakh,Basant,Yalda Night,Chaharshanbe Suri,Sukkot,Shavuot,Tu BiShvat,Yom Kippur,Qatar National Day,Kuwait National Day,Oman National Day',
  'Europe more': 'Carnival of Binche,Cologne Carnival,Fasching,Palio di Siena,Ferragosto,Las Fallas,Semana Santa,Feria de Abril,Fete de la Musique,Up Helly Aa,Burns Night,Notting Hill Carnival,Eisteddfod,Walpurgis Night,St Lucia Day,St Nicholas Day,Krampus Night,Maslenitsa,Vyshyvanka Day,Wianki,Tomorrowland,Sziget,Tulip Festival,Battle of the Oranges',
  'Americas more': 'Groundhog Day,Super Bowl Sunday,Juneteenth,Memorial Day,Veterans Day,Labor Day,Coachella,Burning Man,Calgary Stampede,Barranquilla Carnival,Festa Junina,Oruro Carnival,Guelaguetza,Fiesta de la Candelaria,Crop Over,Trinidad Carnival,Mexican Independence Day,Brazil Independence Day',
  'Africa and Oceania': 'Durbar Festival,Gerewol,Umhlanga,Reed Dance,Cape Town Carnival,Fes Music Festival,Lake of Stars,Odunde,New Yam Festival,Eyo Festival,Meskel,Marrakech Festival,Heritage Day,Freedom Day,Australia Day,Anzac Day,Waitangi Day,Matariki,Melbourne Cup,Vivid Sydney,Pasifika',
}, () => ({ colors: ['#f59e0b', '#db2777'] }));

more(categories, {
  'Personal moments': 'First day at school,First job,Promotion,New home,New car,New bike,Engagement day,Proposal day,Pregnancy announcement,Gender reveal,Cradle ceremony,First step,Get well soon,Congratulations,Thank you,Sorry,Miss you,Best wishes,Welcome,Send off,Self love,Daily vlog,My journey,Year recap,Throwback',
  'Functions': 'Ear boring ceremony,Upanayanam,Seemantham,Valaikappu,Manjal Neerattu,Sashtiapthapoorthi,Kumbabishekam,Bhoomi Puja,Grand opening,Silver jubilee,Golden jubilee,Annual day,Sports day,Freshers party,Alumni meet,Award ceremony,Flag hoisting,Blood donation camp',
  'Business more': 'Textile shop,Jewellery,Mobile shop,Bakery,Restaurant offer,Gym offer,Beauty parlour,Bridal makeup,Photography studio,Travels,Tuition centre,Hospital,Electronics,Furniture,Supermarket,Flower shop,Event planner,Catering',
  'Hobbies and interests': 'Gaming,Dance,Singing,Art,Craft,Reading,Gardening,Farming,Fishing,Cycling,Trekking,Camping,Tech,Science,Nature,Wildlife,Astrology,Comedy,News,Social awareness',
}, () => ({ colors: ['#6366f1', '#0ea5e9'], subs: [] }));

['birthday', 'wedding', 'anniversary', 'baby', 'mom', 'dad', 'amma', 'appa', 'brother', 'sister', 'husband', 'wife', 'bestie', 'couple', 'crush', 'breakup', 'sad', 'happy', 'attitude', 'swag', 'village', 'city', 'nature', 'beach', 'rain', 'sunset', 'travel', 'bike', 'car', 'gym', 'fitness', 'food', 'fashion', 'saree', 'traditional', 'school', 'college', 'office', 'farewell', 'business', 'offer', 'sale', 'opening', 'temple', 'murugan', 'sivan', 'amman', 'jesus', 'islam', 'patriotic', 'india', 'festival', 'quotes', 'motivation', 'success', 'memories', 'good morning', 'good night', 'vintage', 'glitch', 'bokeh', 'gold', 'floral', 'black and white', 'collage', 'split screen', 'typewriter', 'zoom', 'shake', 'flash', 'new', 'premium', 'simple', 'kids', 'women', 'men'].forEach(t => { if (!tags.includes(t)) tags.push(t); });

const merge = (saved = [], built) => [
  ...saved.map(x => ({ ...built.find(b => b.id === x.id), ...x })),
  ...built.filter(b => !saved.some(x => x.id === b.id)),
];

/** Saved (database) entries win; built-in ones fill in the rest. */
export { tags as ALL_TAGS };
export const withDefaults = (t) => t && ({
  ...t, categories: merge(t.categories, categories), festivals: merge(t.festivals, festivals),
  tags: [...new Set([...(t.tags ?? []), ...tags])],
});
