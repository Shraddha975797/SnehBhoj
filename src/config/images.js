// Every photograph on the site is configured here.
// Save a photo in public/assets/images/ with the file name below; no other change is needed.
//   ratio     width / height of the frame
//   position  which part stays visible when cropped (CSS object-position)
//   size      recommended pixels, shown on the placeholder
//   alt       description in each language
const folder = '/assets/images';
const photo = (file, ratio, size, en, hi, position = 'center') => ({ src: `${folder}/${file}`, ratio, size, position, alt: { en, hi } });

export const IMAGES = {
  hero: photo('hero-dabbawala-street.jpg', '16 / 9', '2400 × 1350', 'Mumbai Dabbawala, since 1890: a dabbawala cycling with tiffins along the Mumbai waterfront', 'मुंबई डब्बावाला, 1890 से: मुंबई के समुद्र किनारे टिफ़िन लेकर साइकिल चलाता डब्बावाला'),
  problem: photo('dabbawala-sorting-at-station.jpg', '4 / 5', '1200 × 1500', 'Tiffins being sorted outside a railway station', 'रेलवे स्टेशन के बाहर छाँटे जा रहे टिफ़िन'),
  journey: photo('dabbawala-cycle-delivery.jpg', '1226 / 1283', '1226 × 1283', 'A dabbawala delivering tiffins by bicycle', 'साइकिल से टिफ़िन पहुँचाता डब्बावाला'),
  food: photo('tiffin-home-cooked-food.jpg', '4 / 3', '1600 × 1200', 'Home-cooked food packed in a tiffin box', 'टिफ़िन में रखा घर का खाना'),
  about: photo('about-tiffin-collection.jpg', '3 / 2', '1500 × 1000', 'Tiffin boxes collected and ready to travel', 'इकट्ठे किए गए, भेजने को तैयार टिफ़िन'),
  auth: photo('auth-tiffin-carriers.jpg', '4 / 5', '1200 × 1500', 'A row of tiffin carriers', 'टिफ़िन के डिब्बों की कतार'),
  footer: photo('footer-mumbai-suburban-train.jpg', '3 / 1', '900 × 300', 'Dabbawalas carrying a long crate of tiffins at a Mumbai railway station', 'मुंबई के रेलवे स्टेशन पर टिफ़िन का लंबा क्रेट ले जाते डब्बावाले', 'center 60%'),
};

// Required by the photo licence (CC BY 2.0).
IMAGES.about.credit = {
  text: 'Photo: Ninara, CC BY 2.0',
  href: 'https://commons.wikimedia.org/wiki/File:Dabbawala,_Mumbai,_India_(52822285094).jpg',
};
