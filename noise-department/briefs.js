// Noise Department: briefs in families. The four choices in a turn come from ONE family.
// families[]: { id, name, briefs: [{ id, text }] }. A brief is shown as written ("A dragon sneezing").
window.PARTY_CONTENT = {
  game: 'noise-department',
  version: 1,
  families: [
    { id: 'snz', name: 'Sneezes', briefs: [
      { id: 'snz-dragon', text: 'A dragon sneezing' },
      { id: 'snz-mouse', text: 'A mouse sneezing' },
      { id: 'snz-elephant', text: 'An elephant sneezing' },
      { id: 'snz-robot', text: 'A robot sneezing' },
      { id: 'snz-giant', text: 'A giant sneezing in a cave' },
      { id: 'snz-kitten', text: 'A kitten sneezing twice' },
      { id: 'snz-library', text: 'A sneeze held in at the library' }
    ] },
    { id: 'door', name: 'Doors', briefs: [
      { id: 'door-castle', text: 'A creaky castle door' },
      { id: 'door-ship', text: 'A spaceship door sliding open' },
      { id: 'door-wind', text: 'A door slammed by the wind' },
      { id: 'door-fridge', text: 'A fridge door, then a happy gasp' },
      { id: 'door-shop', text: 'Sliding doors at a shop' },
      { id: 'door-book', text: 'A secret bookcase door' },
      { id: 'door-gate', text: 'A rusty garden gate' },
      { id: 'door-flap', text: 'A cat flap in a hurry' }
    ] },
    { id: 'veh', name: 'Engines', briefs: [
      { id: 'veh-tractor', text: 'An old tractor starting' },
      { id: 'veh-scooter', text: 'A scooter going uphill' },
      { id: 'veh-steam', text: 'A steam train leaving' },
      { id: 'veh-racer', text: 'A racing car going past' },
      { id: 'veh-bus', text: 'A bus braking at a stop' },
      { id: 'veh-heli', text: 'A helicopter landing' },
      { id: 'veh-boat', text: 'A small boat with a tiny motor' },
      { id: 'veh-nostart', text: 'A car that will not start' }
    ] },
    { id: 'farm', name: 'Farmyard', briefs: [
      { id: 'farm-cow', text: 'A sleepy cow' },
      { id: 'farm-goose', text: 'A very cross goose' },
      { id: 'farm-rooster', text: 'A rooster who overslept' },
      { id: 'farm-sheep', text: 'A sheep that is lost' },
      { id: 'farm-pig', text: 'A pig finding lunch' },
      { id: 'farm-horse', text: 'A horse laughing' },
      { id: 'farm-donkey', text: 'A donkey who disagrees' },
      { id: 'farm-hen', text: 'A hen proud of an egg' }
    ] },
    { id: 'wild', name: 'Wild animals', briefs: [
      { id: 'wild-monkey', text: 'A monkey with good news' },
      { id: 'wild-lion', text: 'A lion yawning' },
      { id: 'wild-snake', text: 'A snake giving a speech' },
      { id: 'wild-elephant', text: 'An elephant calling its friends' },
      { id: 'wild-frogs', text: 'A choir of frogs' },
      { id: 'wild-hyena', text: 'A hyena hearing a joke' },
      { id: 'wild-wolf', text: 'A wolf howling out of tune' },
      { id: 'wild-seal', text: 'A seal asking for fish' }
    ] },
    { id: 'pet', name: 'Pets', briefs: [
      { id: 'pet-catfood', text: 'A cat wanting breakfast' },
      { id: 'pet-rabbit', text: 'A rabbit crunching a carrot' },
      { id: 'pet-doorbell', text: 'A dog hearing the doorbell' },
      { id: 'pet-dream', text: 'A dog dreaming' },
      { id: 'pet-hamster', text: 'A hamster on a squeaky wheel' },
      { id: 'pet-puppy', text: 'A puppy trying its first bark' },
      { id: 'pet-purr', text: 'A cat purring on a lap' },
      { id: 'pet-parrot', text: 'A parrot copying a phone' }
    ] },
    { id: 'bird', name: 'Birds', briefs: [
      { id: 'bird-owl', text: 'An owl at midnight' },
      { id: 'bird-gull', text: 'A seagull stealing a snack' },
      { id: 'bird-pigeon', text: 'A pigeon on a windowsill' },
      { id: 'bird-pecker', text: 'A woodpecker at work' },
      { id: 'bird-cuckoo', text: 'A cuckoo clock striking three' },
      { id: 'bird-duck', text: 'A duck landing on a pond' },
      { id: 'bird-crow', text: 'A crow complaining' },
      { id: 'bird-dawn', text: 'A tiny bird singing at dawn' }
    ] },
    { id: 'bug', name: 'Insects', briefs: [
      { id: 'bug-mosquito', text: 'A mosquito by your ear' },
      { id: 'bug-bee', text: 'A bee inside a flower' },
      { id: 'bug-fly', text: 'A fly bumping a window' },
      { id: 'bug-cricket', text: 'A cricket at dusk' },
      { id: 'bug-wasp', text: 'A wasp inspecting a picnic' },
      { id: 'bug-cicada', text: 'A cicada on a hot day' },
      { id: 'bug-caterpillar', text: 'A caterpillar munching a leaf' }
    ] },
    { id: 'dino', name: 'Prehistoric beasts', briefs: [
      { id: 'dino-roar', text: 'A big dinosaur roaring' },
      { id: 'dino-hatch', text: 'A baby dinosaur hatching' },
      { id: 'dino-flyer', text: 'A pterodactyl screeching overhead' },
      { id: 'dino-munch', text: 'A long-necked dinosaur munching' },
      { id: 'dino-steps', text: 'Dinosaur footsteps coming closer' },
      { id: 'dino-mammoth', text: 'A mammoth trumpeting' },
      { id: 'dino-mud', text: 'A dinosaur stuck in mud' }
    ] },
    { id: 'wx', name: 'Weather', briefs: [
      { id: 'wx-thunder', text: 'Thunder far away' },
      { id: 'wx-tinroof', text: 'Rain on a tin roof' },
      { id: 'wx-keyhole', text: 'Wind through a keyhole' },
      { id: 'wx-hail', text: 'Hail on a car' },
      { id: 'wx-umbrella', text: 'A gust stealing an umbrella' },
      { id: 'wx-snow', text: 'Boots crunching in snow' },
      { id: 'wx-gutter', text: 'A dripping gutter' },
      { id: 'wx-flag', text: 'Wind flapping a flag' }
    ] },
    { id: 'kit', name: 'Kitchen', briefs: [
      { id: 'kit-kettle', text: 'A kettle coming to the boil' },
      { id: 'kit-popcorn', text: 'Popcorn popping' },
      { id: 'kit-toast', text: 'Toast popping up' },
      { id: 'kit-egg', text: 'An egg frying' },
      { id: 'kit-blender', text: 'A blender full of ice' },
      { id: 'kit-soup', text: 'A pot of soup bubbling' },
      { id: 'kit-micro', text: 'A microwave finishing' },
      { id: 'kit-whisk', text: 'A whisk in a metal bowl' }
    ] },
    { id: 'h2o', name: 'Water', briefs: [
      { id: 'h2o-bath', text: 'A bath draining' },
      { id: 'h2o-tap', text: 'A tap dripping at night' },
      { id: 'h2o-dive', text: 'A dive into a pool' },
      { id: 'h2o-wave', text: 'A wave on pebbles' },
      { id: 'h2o-straw', text: 'A straw at the bottom of a glass' },
      { id: 'h2o-hose', text: 'A garden hose turned on' },
      { id: 'h2o-well', text: 'A pebble dropped down a well' },
      { id: 'h2o-puddle', text: 'Jumping in a puddle' }
    ] },
    { id: 'home', name: 'Machines at home', briefs: [
      { id: 'home-washer', text: 'A washing machine on spin' },
      { id: 'home-vacuum', text: 'A vacuum cleaner eating a sock' },
      { id: 'home-printer', text: 'An old printer printing' },
      { id: 'home-dryer', text: 'A hair dryer on full blast' },
      { id: 'home-sewing', text: 'A sewing machine racing along' },
      { id: 'home-mower', text: 'A lawnmower starting' },
      { id: 'home-fan', text: 'A wobbly ceiling fan' },
      { id: 'home-clock', text: 'A clock ticking too loudly' }
    ] },
    { id: 'spook', name: 'Storybook creatures', briefs: [
      { id: 'spook-ghost', text: 'A shy ghost' },
      { id: 'spook-giant', text: 'A giant humming a lullaby' },
      { id: 'spook-snore', text: 'A dragon snoring' },
      { id: 'spook-troll', text: 'A troll under a bridge' },
      { id: 'spook-yeti', text: 'A yeti stepping on a toy brick' },
      { id: 'spook-sea', text: 'A sea monster blowing bubbles' },
      { id: 'spook-wolf', text: 'A werewolf at full moon' },
      { id: 'spook-mummy', text: 'A mummy asking for directions' }
    ] },
    { id: 'bot', name: 'Robots and computers', briefs: [
      { id: 'bot-wake', text: 'A robot waking up' },
      { id: 'bot-battery', text: 'A robot running out of battery' },
      { id: 'bot-dance', text: 'A robot dancing' },
      { id: 'bot-keys', text: 'A keyboard typed in a hurry' },
      { id: 'bot-think', text: 'A computer thinking hard' },
      { id: 'bot-over', text: 'Losing a video game' },
      { id: 'bot-toy', text: 'A wind-up toy robot walking' },
      { id: 'bot-error', text: 'A computer saying no' }
    ] },
    { id: 'space', name: 'Space', briefs: [
      { id: 'space-rocket', text: 'A rocket taking off' },
      { id: 'space-laser', text: 'A laser beam' },
      { id: 'space-ufo', text: 'A flying saucer landing' },
      { id: 'space-teleport', text: 'Someone teleporting' },
      { id: 'space-radio', text: 'A radio message from aliens' },
      { id: 'space-airlock', text: 'An airlock opening' },
      { id: 'space-meteor', text: 'A meteor whooshing past' },
      { id: 'space-hello', text: 'A tiny alien saying hello' }
    ] },
    { id: 'band', name: 'Instruments by mouth', briefs: [
      { id: 'band-trumpet', text: 'A trumpet fanfare' },
      { id: 'band-violin', text: 'A violin on its first lesson' },
      { id: 'band-drums', text: 'A drum roll and a cymbal' },
      { id: 'band-pipes', text: 'Bagpipes warming up' },
      { id: 'band-guitar', text: 'An electric guitar solo' },
      { id: 'band-tuba', text: 'A tuba going down the stairs' },
      { id: 'band-triangle', text: 'One proud triangle note' },
      { id: 'band-recorder', text: 'A recorder played too hard' }
    ] },
    { id: 'sport', name: 'Sport', briefs: [
      { id: 'sport-miss', text: 'A crowd watching a near miss' },
      { id: 'sport-goal', text: 'A crowd when the goal goes in' },
      { id: 'sport-tennis', text: 'A long tennis rally' },
      { id: 'sport-pingpong', text: 'A table tennis rally' },
      { id: 'sport-whistle', text: 'A referee who loves the whistle' },
      { id: 'sport-hoop', text: 'A ball bouncing, then the net' },
      { id: 'sport-skate', text: 'Ice skates stopping fast' },
      { id: 'sport-bowling', text: 'A bowling ball hitting the pins' }
    ] },
    { id: 'alarm', name: 'Bells and alarms', briefs: [
      { id: 'alarm-clock', text: 'An alarm clock nobody wants' },
      { id: 'alarm-chirp', text: 'A smoke alarm with a low battery' },
      { id: 'alarm-reverse', text: 'A truck beeping in reverse' },
      { id: 'alarm-fog', text: 'A foghorn at sea' },
      { id: 'alarm-bike', text: 'A bicycle bell' },
      { id: 'alarm-doorbell', text: 'A doorbell rung three times' },
      { id: 'alarm-school', text: 'A school bell' },
      { id: 'alarm-fire', text: 'A fire engine going past' }
    ] },
    { id: 'laugh', name: 'Laughs', briefs: [
      { id: 'laugh-villain', text: "A villain's laugh" },
      { id: 'laugh-giant', text: "A jolly giant's laugh" },
      { id: 'laugh-witch', text: "A witch's cackle" },
      { id: 'laugh-baby', text: 'A baby giggling' },
      { id: 'laugh-hidden', text: 'A giggle held in during class' },
      { id: 'laugh-polite', text: 'A polite laugh at a bad joke' },
      { id: 'laugh-robot', text: 'A robot learning to laugh' }
    ] },
    { id: 'trip', name: 'Travel', briefs: [
      { id: 'trip-station', text: 'A muffled station announcement' },
      { id: 'trip-plane', text: 'A plane taking off' },
      { id: 'trip-pilot', text: 'The pilot speaking' },
      { id: 'trip-ding', text: 'A lift going ding' },
      { id: 'trip-case', text: 'Suitcase wheels on cobbles' },
      { id: 'trip-metro', text: 'An underground train arriving' },
      { id: 'trip-ferry', text: 'A ferry sounding its horn' }
    ] },
    { id: 'oops', name: 'Small accidents', briefs: [
      { id: 'oops-blocks', text: 'A tower of blocks falling' },
      { id: 'oops-cutlery', text: 'A tray of cutlery dropped' },
      { id: 'oops-marble', text: 'A marble rolling down stairs' },
      { id: 'oops-balloon', text: 'A balloon let go' },
      { id: 'oops-pop', text: 'A balloon popping' },
      { id: 'oops-wrap', text: 'Bubble wrap being popped' },
      { id: 'oops-zip', text: 'A zip getting stuck' },
      { id: 'oops-ketchup', text: 'The last sauce in the bottle' }
    ] }
  ]
};
