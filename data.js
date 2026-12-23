'use strict';

// Secret words for Word Hunt (all 5 letters)
const WORDS = `about above actor adult agent alarm album alien apple arena armor award bacon badge beach
beard berry blade blank blaze blend bloom board bonus brain brave bread brick bride brush cabin camel
candy cargo charm chase cheek chess chief child chili cider cliff climb clock cloud coach coral couch
crane crown crumb curve dance delta diary ditch dough draft drama dream drift eagle earth elbow ember
empty fable faith feast fence fever field flame flask float flood flour focus forge frame frost fruit
ghost giant glass globe glove grain grape grass gravy guard guest happy heart honey horse hotel house
ivory jelly jewel joker juice knife label laser lemon light linen llama lucky lunar magic mango maple
march medal melon metal mouse music nerve noble novel ocean olive onion opera orbit otter paint panda
paper party pasta peach pearl piano pilot pizza plant plaza polar pouch pride prize quest quiet quilt
radar raven river robot roast royal salad sauce scarf scout shade shark sheep shell shine skate skirt
slice smile snack snake solar spark spice spoon sport squad steam stone storm story sugar sunny swamp
sweet table tiger toast tower track train treat trend truck tulip uncle unity vapor venom video vivid
voice wagon whale wheat world yacht youth zebra`.split(/\s+/).filter(Boolean);

// Scramble words (picked to avoid other common anagrams)
const SCRAMBLE = `blanket captain dolphin freedom giraffe journey kitchen mystery octopus pancake quarter
rainbow thunder umbrella volcano whistle pumpkin cabbage balloon chicken diamond fantasy gallery harvest
iceberg jackpot kingdom library monster network orchard penguin pyramid rooster scooter uniform vampire
wizard zombie puzzle rocket candle banana cactus castle cookie dragon falcon garlic hammer island jungle
kitten ladder magnet napkin pirate rabbit saddle tomato turkey violin window yogurt zipper button circus
donkey guitar helmet insect jacket lizard muffin noodle pickle quartz ribbon tunnel velvet wallet beetle
cherry coffee`.split(/\s+/).filter(Boolean);

// Link Four puzzles: 4 groups of 4, easiest first
const g = (name, words) => ({ name, words: words.split(' ') });
const GRIDS = [
  [g('Pizza toppings', 'PEPPERONI MUSHROOM OLIVE ONION'), g('Planets', 'MARS VENUS SATURN MERCURY'),
   g('Card games', 'POKER BRIDGE RUMMY HEARTS'), g('___ball', 'FOOT BASKET DODGE SNOW')],
  [g('Fish', 'SALMON TUNA COD TROUT'), g('Chess pieces', 'KING QUEEN BISHOP ROOK'),
   g('Bee things', 'HIVE HONEY WAX STING'), g('Things with keys', 'PIANO KEYBOARD MAP LOCK')],
  [g('Coffee drinks', 'LATTE MOCHA ESPRESSO CAPPUCCINO'), g('Dog breeds', 'POODLE BEAGLE BOXER PUG'),
   g('Weather', 'THUNDER HAIL SLEET FOG'), g('Shades of blue', 'NAVY TEAL COBALT SKY')],
  [g('Tropical fruit', 'MANGO PAPAYA KIWI LYCHEE'), g('Units of time', 'SECOND MINUTE DECADE CENTURY'),
   g('Very hot things', 'STOVE LAVA SUN CHILI'), g('___fly', 'BUTTER DRAGON FIRE HOUSE')],
  [g('Instruments', 'VIOLIN TRUMPET FLUTE CELLO'), g('Cheeses', 'BRIE CHEDDAR GOUDA FETA'),
   g('Up in the sky', 'CLOUD KITE COMET MOON'), g('___cake', 'CUP PAN CHEESE SPONGE')],
  [g('Shapes', 'CIRCLE SQUARE TRIANGLE OVAL'), g('Joints', 'ELBOW KNEE ANKLE WRIST'),
   g('Desserts', 'BROWNIE PIE SUNDAE MOUSSE'), g('Sports with nets', 'TENNIS VOLLEYBALL HOCKEY BADMINTON')],
  [g('Pasta', 'PENNE RAVIOLI LASAGNA FUSILLI'), g('Sea creatures', 'SHARK OCTOPUS WHALE SQUID'),
   g('Has wheels', 'SKATEBOARD TRAIN WAGON BIKE'), g('Superpowers', 'FLIGHT STRENGTH SPEED INVISIBILITY')],
  [g('Gems', 'RUBY EMERALD SAPPHIRE DIAMOND'), g('Breakfast', 'WAFFLE PANCAKE BAGEL OMELET'),
   g('Rainbow colors', 'RED ORANGE YELLOW VIOLET'), g('Camping gear', 'TENT LANTERN COMPASS CANTEEN')],
  [g('Ice cream flavors', 'VANILLA CHOCOLATE STRAWBERRY PISTACHIO'), g('In a classroom', 'CHALK DESK RULER GLOBE'),
   g('Has a shell', 'EGG TURTLE SNAIL TACO'), g('___stone', 'KEY MILE BRIM LIME')],
  [g('Currencies', 'DOLLAR EURO YEN PESO'), g('Units of measure', 'INCH METER POUND OUNCE'),
   g('Sticky things', 'GLUE TAPE HONEY SYRUP'), g('___board', 'SKATE SNOW SURF CARD')],
  [g('Hot drinks', 'TEA COCOA CIDER COFFEE'), g('Has stripes', 'ZEBRA TIGER BARCODE SKUNK'),
   g('At the beach', 'TIDE WAVE CURRENT REEF'), g('Painters', 'MONET PICASSO DALI REMBRANDT')],
  [g('Hospital jobs', 'NURSE DOCTOR SURGEON PARAMEDIC'), g('Breads', 'BAGUETTE CROISSANT PRETZEL BRIOCHE'),
   g('Shades of red', 'CRIMSON SCARLET MAROON CHERRY'), g('___light', 'MOON FLASH SPOT HEAD')],
  [g('Desert things', 'CACTUS CAMEL SAND OASIS'), g('Night animals', 'OWL BAT RACCOON MOTH'),
   g('Computer parts', 'MOUSE MONITOR KEYBOARD CHIP'), g('Things you fold', 'PAPER LAUNDRY NAPKIN CHAIR')],
  [g('Halloween', 'GHOST PUMPKIN WITCH CANDY'), g('Ways to say hi', 'HELLO HOWDY HEY GREETINGS'),
   g('Pirate stuff', 'PARROT TREASURE PLANK CANNON'), g('Has wings', 'AIRPLANE ANGEL BUTTERFLY DRAGON')],
  [g('Winter sports', 'SKIING CURLING LUGE BOBSLED'), g('Hairstyles', 'BRAID BUN MOHAWK PONYTAIL'),
   g('Sandwiches', 'CLUB REUBEN PANINI SUB'), g('Golf scores', 'BIRDIE EAGLE PAR BOGEY')],
  [g('Fast food', 'BURGER FRIES NUGGET SHAKE'), g('In a toolbox', 'HAMMER WRENCH PLIERS SCREWDRIVER'),
   g('Dances', 'SALSA TANGO WALTZ TWIST'), g('Dips', 'GUACAMOLE HUMMUS QUESO RANCH')],
  [g('Kitchen appliances', 'TOASTER BLENDER KETTLE MICROWAVE'), g('Insects', 'ANT BEETLE CRICKET WASP'),
   g('Movie genres', 'HORROR COMEDY WESTERN MUSICAL'), g('Things that bounce', 'BALL TRAMPOLINE CHECK KANGAROO')],
  [g('Fabrics', 'COTTON SILK DENIM WOOL'), g('Nuts', 'ALMOND CASHEW PECAN WALNUT'),
   g('Mountains', 'EVEREST KILIMANJARO FUJI DENALI'), g('___corn', 'POP CANDY UNI PEPPER')],
  [g('Bodies of water', 'LAKE POND LAGOON BAY'), g('Office supplies', 'STAPLER PAPERCLIP BINDER HIGHLIGHTER'),
   g('Cat breeds', 'SIAMESE PERSIAN SPHYNX BENGAL'), g('Spicy', 'WASABI JALAPENO SRIRACHA HORSERADISH')],
  [g('Birthday party', 'CAKE BALLOON CANDLE PRESENT'), g('Parts of a clock', 'HAND FACE DIAL ALARM'),
   g('In space', 'COMET NEBULA GALAXY ASTEROID'), g('___time', 'HALF OVER BED PLAY')],
];

// Rare Find categories. Tiers: c common, u uncommon, r rare, d deep cut.
// Entries are comma separated; "a|b" means b is also accepted for a.
const CATEGORIES = [
  {
    prompt: 'Name an ocean animal', jackpot: 'leafy seadragon',
    c: 'shark, whale, dolphin, octopus, jellyfish|jelly fish, crab, lobster, starfish|sea star, seal, sea turtle|turtle, squid, shrimp, clownfish|clown fish, tuna',
    u: 'stingray|ray, orca|killer whale, walrus, sea lion, eel, seahorse|sea horse, manta ray|manta, narwhal, sea urchin|urchin, oyster, clam, swordfish, hammerhead|hammerhead shark, barracuda, coral, sea anemone|anemone, penguin, sea otter|otter, pufferfish|blowfish|puffer fish, great white|great white shark',
    r: 'manatee, dugong, beluga|beluga whale, cuttlefish, nautilus, lionfish, moray eel|moray, marlin, sailfish, anglerfish, sea cucumber, mussel, scallop, plankton, barnacle, halibut, flounder, grouper, porpoise, humpback whale|humpback, blue whale, sperm whale, mahi mahi|dorado, sardine, anchovy, herring, cod, mackerel, krill',
    d: 'blobfish, ocean sunfish|mola mola|sunfish|mola, oarfish, vampire squid, frilled shark, goblin shark, nudibranch|sea slug, giant isopod|isopod, coelacanth, wobbegong, mantis shrimp, siphonophore, gulper eel|pelican eel, hagfish, leafy seadragon|leafy sea dragon|sea dragon, lamprey, remora, chiton, sea pen, triggerfish, blue tang|tang, parrotfish, wrasse, sea butterfly, dumbo octopus, cookiecutter shark',
  },
  {
    prompt: 'Name a fruit', jackpot: 'jabuticaba',
    c: 'apple, banana, orange, grape, strawberry, watermelon, pineapple, mango, peach, pear, cherry, lemon, blueberry, kiwi|kiwifruit',
    u: 'lime, plum, raspberry, blackberry, coconut, papaya, cantaloupe, honeydew, grapefruit, apricot, nectarine, pomegranate, fig, avocado, tomato, cranberry, tangerine|mandarin|clementine',
    r: 'lychee|litchi, passion fruit, dragon fruit|pitaya, guava, persimmon, kumquat, date, starfruit|carambola|star fruit, gooseberry, elderberry, mulberry, boysenberry, quince, jackfruit, plantain, olive, currant, huckleberry, prune, raisin',
    d: 'durian, rambutan, mangosteen, cherimoya|custard apple, feijoa, tamarind, loquat, salak|snake fruit, soursop|guanabana, longan, pawpaw, medlar, ugli fruit, jabuticaba, miracle fruit, kiwano|horned melon, yuzu, buddhas hand|buddha hand, ackee, ground cherry|physalis, cloudberry, lingonberry, sapodilla, marionberry',
  },
  {
    prompt: 'Name a dog breed', jackpot: 'komondor',
    c: 'labrador|lab|labrador retriever, golden retriever|golden, german shepherd, poodle, bulldog, beagle, chihuahua|chiwawa|chiuaua, pug, husky|siberian husky, dachshund|wiener dog|sausage dog, rottweiler, boxer, pit bull|pitbull',
    u: 'corgi, shih tzu, great dane, border collie, collie, doberman|dobermann, yorkshire terrier|yorkie, maltese, pomeranian, cocker spaniel, dalmatian, bernese mountain dog|bernese, saint bernard|st bernard, greyhound, australian shepherd|aussie, french bulldog|frenchie, mastiff, schnauzer, bichon frise|bichon, shiba inu|shiba',
    r: 'akita, samoyed, newfoundland, basset hound, bloodhound, weimaraner, vizsla, whippet, chow chow, sheltie|shetland sheepdog, cavalier king charles spaniel|cavalier, havanese, papillon, boston terrier, bull terrier, jack russell|jack russell terrier, malamute|alaskan malamute, shar pei, pekingese, rhodesian ridgeback|ridgeback, irish setter, great pyrenees, cane corso, goldendoodle|labradoodle',
    d: 'basenji, xoloitzcuintli|xolo, puli, komondor, borzoi, saluki, otterhound, bedlington terrier, chinook, lagotto romagnolo, kooikerhondje, azawakh, mudi, lowchen, affenpinscher, schipperke, leonberger, keeshond, briard, catahoula, norwegian lundehund|lundehund, plott hound',
  },
  {
    prompt: 'Name a vegetable', jackpot: 'romanesco',
    c: 'carrot, broccoli, potato, lettuce, tomato, corn, onion, cucumber, spinach, bell pepper|pepper, celery, pea, green bean',
    u: 'cabbage, cauliflower, zucchini|courgette, garlic, mushroom, asparagus, eggplant|aubergine, kale, sweet potato, radish, beet|beetroot, pumpkin, squash, brussels sprout|brussel sprout',
    r: 'artichoke, leek, turnip, parsnip, okra, bok choy|pak choi, arugula|rocket, chard|swiss chard, shallot, fennel, collard greens|collards, rutabaga|swede, jalapeno, scallion|green onion|spring onion, butternut squash, edamame, watercress, endive, snow pea',
    d: 'kohlrabi, celeriac, jicama, salsify, romanesco, daikon, taro, yam, cassava|yuca, fiddlehead, chayote, sunchoke|jerusalem artichoke, burdock, lotus root, radicchio, mizuna, samphire, cardoon, broccoli rabe|rapini, ramps|ramp, tomatillo, purslane',
  },
  {
    prompt: 'Name a sport', jackpot: 'sepak takraw',
    c: 'soccer|football, basketball, baseball, tennis, golf, hockey|ice hockey, volleyball, swimming, boxing, american football, track|running',
    u: 'rugby, cricket, badminton, wrestling, skiing, snowboarding, surfing, skateboarding, cycling, bowling, table tennis|ping pong, gymnastics, lacrosse, softball, karate, judo, mma, archery, fencing',
    r: 'water polo, polo, rowing, sailing, curling, bobsled|bobsleigh, luge, handball, squash, pickleball, triathlon, diving, equestrian|horse riding, kayaking|canoeing, rock climbing|climbing, figure skating, speed skating, biathlon, weightlifting, taekwondo, darts, snooker, billiards|pool',
    d: 'sepak takraw, hurling, kabaddi, jai alai, korfball, bandy, shinty, underwater hockey, bossaball, sumo, skeleton, hammer throw, modern pentathlon|pentathlon, canoe polo, roller derby, ultimate frisbee|ultimate, disc golf, kendo, buzkashi, pesapallo, teqball, croquet, cornhole',
  },
  {
    prompt: 'Name a musical instrument', jackpot: 'theremin',
    c: 'guitar, piano, drum|drums, violin, flute, trumpet, saxophone|sax, bass guitar|bass, keyboard',
    u: 'cello, clarinet, harp, trombone, ukulele, harmonica, tuba, banjo, accordion, xylophone, tambourine, oboe, french horn|horn, viola, synthesizer|synth, organ, recorder, triangle',
    r: 'bassoon, mandolin, double bass|upright bass|contrabass, piccolo, glockenspiel, marimba, bagpipes, sitar, cymbal, bongo, conga, timpani, harpsichord, cowbell, kazoo, maraca, euphonium, lute, steel drum|steel pan, castanet, vibraphone',
    d: 'theremin, didgeridoo, hurdy gurdy, erhu, koto, shamisen, kalimba|thumb piano|mbira, oud, balalaika, sousaphone, celesta, zither, dulcimer, shakuhachi, tabla, ocarina, bouzouki, handpan|hang drum, sackbut, crumhorn, lyre, cajon, bodhran',
  },
  {
    prompt: 'Name something in a kitchen', jackpot: 'spurtle',
    c: 'fork, knife, spoon, plate, bowl, cup, frying pan|pan, pot, oven, stove, fridge|refrigerator, microwave, sink, toaster, blender, kettle, spatula',
    u: 'whisk, ladle, colander, cutting board|chopping board, dishwasher, mug, glass, napkin, oven mitt, tongs, peeler, grater, rolling pin, measuring cup, can opener, coffee maker, freezer, timer, sponge, apron, cabinet|cupboard',
    r: 'mandoline, zester, sieve|strainer, mortar and pestle|mortar|pestle, salad spinner, garlic press, baster, skillet, wok, dutch oven, slow cooker|crockpot, air fryer, food processor, stand mixer|mixer, ramekin, trivet, chopsticks, corkscrew, thermometer, bread box, spice rack, pressure cooker|instant pot',
    d: 'mezzaluna, bain marie, cheesecloth, tagine, chinois, pastry brush, piping bag, melon baller, egg separator, lemon squeezer|juicer, sous vide, dehydrator, spurtle, tamis, butter churn, pie bird, nutcracker, bench scraper, cleaver, apple corer, mandolin slicer',
  },
  {
    prompt: 'Name a color', jackpot: 'glaucous',
    c: 'red, blue, green, yellow, orange, purple, pink, black, white, brown, gray|grey',
    u: 'teal, navy, maroon, turquoise, violet, indigo, gold, silver, beige, tan, lavender, magenta, cyan, lime, peach, cream, olive, coral',
    r: 'crimson, scarlet, burgundy, mauve, periwinkle, chartreuse, ochre|ocher, sienna, taupe, khaki, aquamarine|aqua, fuchsia, lilac, salmon, mint, emerald, cobalt, ivory, charcoal, mustard, rust, plum',
    d: 'vermilion, cerulean, puce, celadon, gamboge, viridian, heliotrope, wenge, zaffre, smaragdine, falu red, glaucous, xanadu, eburnean, fulvous, sarcoline, amaranth, carmine, ecru, razzmatazz, sepia, umber, cinnabar',
  },
  {
    prompt: 'Name a country in Europe', jackpot: 'liechtenstein',
    c: 'france, germany, italy, spain, united kingdom|uk|england|britain|great britain, ireland, portugal, greece, russia, sweden, norway, poland, switzerland, netherlands|holland',
    u: 'belgium, austria, denmark, finland, ukraine, iceland, scotland, wales, hungary, czechia|czech republic, croatia, romania, turkey',
    r: 'bulgaria, serbia, slovakia, slovenia, lithuania, latvia, estonia, belarus, luxembourg, monaco, albania, bosnia|bosnia and herzegovina, montenegro, malta, cyprus, moldova, north macedonia|macedonia',
    d: 'liechtenstein, andorra, san marino, vatican city|vatican|holy see, kosovo, georgia, armenia, azerbaijan, kazakhstan, northern ireland',
  },
  {
    prompt: 'Name a bird', jackpot: 'shoebill',
    c: 'eagle, owl, parrot, penguin, chicken, duck, pigeon, crow, robin, seagull|gull, flamingo, ostrich, hawk, swan',
    u: 'peacock|peafowl, hummingbird, woodpecker, cardinal, blue jay|jay, falcon, vulture, pelican, turkey, goose, sparrow, stork, crane, toucan, raven, canary, emu, heron',
    r: 'kingfisher, albatross, puffin, magpie, finch, starling, wren, osprey, condor, kiwi, cockatoo, macaw, parakeet|budgie|budgerigar, quail, pheasant, egret, ibis, cuckoo, roadrunner, swallow, loon, oriole, mockingbird',
    d: 'shoebill, hoatzin, kakapo, cassowary, quetzal, frigatebird, lyrebird, secretary bird, bowerbird, tui, oilbird, potoo, nightjar, booby|blue footed booby, hornbill, spoonbill, kea, avocet, bittern, dodo, takahe, rhea',
  },
];

module.exports = { WORDS, SCRAMBLE, GRIDS, CATEGORIES };
