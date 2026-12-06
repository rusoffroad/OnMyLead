-- Easy ride codes (Chris 2026-12-06, after the Hidden Falls ride: "The join a ride codes are way
-- too hard. Make them phrases that someone can enter instead of random letters and numbers").
--
-- * New rides get a three-word code such as RED-FOX-TRAIL instead of eight random letters and
--   numbers (7F3A9C21). The words are short (3 to 6 letters), common and spelled one way. About
--   1,200 words gives about 1.8 billion codes, the same league as the old 4.3 billion, so a
--   private ride's code still can't be guessed.
-- * Typing a code is forgiving: any case, spaces or no spaces (red fox trail, redfoxtrail and
--   RED-FOX-TRAIL all open the ride), and an old code typed with O for 0 or I/L for 1 still works.
--   This lives in ride_preview(), which every app build already calls when a code isn't an exact
--   match, so riders on older builds get it too.
-- * Nothing old changes: every existing code, link (onmylead.com/r/CODE) and QR code keeps
--   working, custom codes keep their rules (20261101900000), groups, friend links and events keep
--   their codes.
--
-- Word list: our own outdoor words plus a filtered part of the EFF short word list
-- (https://www.eff.org/dice, CC BY 3.0 US), with anything rude, sad or easy to misspell removed.

-- The words a made ride code is built from. Every code made from them still goes through
-- share_code_problem(), so a rude run of letters across two words is never handed out.
create or replace function ride_code_words() returns text[]
language sql immutable parallel safe as $$
  select array[
    -- ride-code-words:start
    'ACE', 'ACORN', 'ACRE', 'AFAR', 'AGATE', 'AGAVE', 'AGENT', 'AGILE', 'AHEAD', 'AIM', 'ALAMO',
    'ALARM', 'ALASKA', 'ALDER', 'ALIKE', 'ALIVE', 'ALOFT', 'ALOHA', 'ALONE', 'ALPHA', 'AMBER', 'AMPLE',
    'ANGEL', 'ANGLE', 'ANGLER', 'ANKLE', 'ANT', 'ANVIL', 'APPLE', 'APRIL', 'APRON', 'AQUA', 'ARCH',
    'ARCHER', 'AREA', 'ARENA', 'AROMA', 'ARROW', 'ARROYO', 'ART', 'ASH', 'ASPEN', 'ASTER', 'ATLAS',
    'ATOM', 'ATV', 'AUDIO', 'AURORA', 'AUSTIN', 'AWAKE', 'AWARD', 'AXE', 'AXIS', 'AXLE', 'AZURE',
    'BACON', 'BADGE', 'BADGER', 'BAGEL', 'BAJA', 'BAKED', 'BAKER', 'BALMY', 'BANJO', 'BANNER', 'BARGE',
    'BARN', 'BARREL', 'BASALT', 'BASIL', 'BASIN', 'BASKET', 'BASS', 'BATH', 'BATON', 'BAY', 'BAYOU',
    'BEACON', 'BEAM', 'BEANS', 'BEAR', 'BEAVER', 'BEE', 'BEETLE', 'BELL', 'BENCH', 'BEND', 'BERRY',
    'BIG', 'BIKE', 'BINGO', 'BIRCH', 'BISON', 'BLACK', 'BLADE', 'BLAST', 'BLAZE', 'BLEND', 'BLINK',
    'BLITZ', 'BLOG', 'BLUE', 'BLUFF', 'BOAT', 'BOBCAT', 'BOG', 'BOISE', 'BOLD', 'BOLT', 'BONUS',
    'BOOK', 'BOOTH', 'BOOTS', 'BOUNCE', 'BOXER', 'BRAKE', 'BRAVE', 'BRAVO', 'BREAD', 'BREEZE',
    'BREEZY', 'BRICK', 'BRIDGE', 'BRIGHT', 'BRING', 'BRINK', 'BRISK', 'BROAD', 'BRONCO', 'BRONZE',
    'BROOK', 'BROOM', 'BRUSH', 'BUCK', 'BUCKET', 'BUCKLE', 'BUD', 'BUGLE', 'BULK', 'BUMPER', 'BUNCH',
    'BUNNY', 'BURGER', 'BUSH', 'BUSY', 'BUTLER', 'BUTTE', 'BUTTON', 'BUZZ', 'CABLE', 'CACHE', 'CACTUS',
    'CADET', 'CAIRN', 'CAKE', 'CALM', 'CAMEL', 'CAMEO', 'CAMP', 'CAMPER', 'CANAL', 'CANDLE', 'CANDY',
    'CANE', 'CANOE', 'CANON', 'CANVAS', 'CANYON', 'CAPE', 'CARD', 'CARGO', 'CAROL', 'CARP', 'CARPET',
    'CARRY', 'CARVE', 'CAVE', 'CAVERN', 'CEDAR', 'CELLO', 'CHAIN', 'CHAIR', 'CHARM', 'CHASE', 'CHEER',
    'CHEERY', 'CHEF', 'CHERRY', 'CHESS', 'CHEST', 'CHIEF', 'CHILI', 'CHILL', 'CHILLY', 'CHIP',
    'CHISEL', 'CHOP', 'CHROME', 'CHUNK', 'CHUNKY', 'CHUTE', 'CIDER', 'CITY', 'CIVIC', 'CLAMP', 'CLASH',
    'CLAW', 'CLAY', 'CLEAN', 'CLEAR', 'CLICK', 'CLIFF', 'CLIMB', 'CLING', 'CLIP', 'CLOAK', 'CLOCK',
    'CLOTH', 'CLOUD', 'CLOVER', 'CLUTCH', 'COACH', 'COAL', 'COAST', 'COAT', 'COBALT', 'COBRA', 'COCOA',
    'COFFEE', 'COIL', 'COLA', 'COLD', 'COLLAR', 'COLT', 'COMET', 'COMIC', 'CONE', 'COOKIE', 'COOL',
    'COPPER', 'CORAL', 'CORK', 'CORN', 'COSMOS', 'COTTON', 'COUGAR', 'COVE', 'COVER', 'COWBOY',
    'COYOTE', 'COZY', 'CRADLE', 'CRAFT', 'CRAFTY', 'CRAG', 'CRANE', 'CRANK', 'CRATE', 'CRAWL',
    'CRAYON', 'CREEK', 'CREST', 'CRISP', 'CROP', 'CROSS', 'CROW', 'CROWD', 'CROWN', 'CRUISE', 'CRUMB',
    'CRUST', 'CUP', 'CURL', 'CURVE', 'CURVY', 'CYAN', 'CYCLE', 'CYMBAL', 'DAILY', 'DAISY', 'DAKOTA',
    'DALLAS', 'DANCE', 'DANDY', 'DAPPER', 'DARING', 'DART', 'DASH', 'DAWN', 'DECK', 'DEEP', 'DEER',
    'DELTA', 'DENIM', 'DENVER', 'DEPTH', 'DERBY', 'DESERT', 'DESK', 'DEW', 'DIESEL', 'DIG', 'DIME',
    'DINGO', 'DIRT', 'DISCO', 'DIVE', 'DIVIDE', 'DOCK', 'DOE', 'DOME', 'DONKEY', 'DONUT', 'DOT',
    'DOUBLE', 'DOVE', 'DOWN', 'DOZER', 'DRAW', 'DRAWER', 'DRIFT', 'DRILL', 'DRIVE', 'DRIVER', 'DRONE',
    'DROP', 'DROVE', 'DROVER', 'DRUM', 'DRY', 'DUCK', 'DUNE', 'DUSK', 'DUST', 'DUSTY', 'DYNAMO',
    'EAGER', 'EAGLE', 'EARLY', 'EARTH', 'EASEL', 'EAST', 'EBONY', 'ECHO', 'EDGE', 'ELBOW', 'ELDER',
    'ELK', 'ELKO', 'ELM', 'EMBER', 'ENGINE', 'ETCH', 'FALCON', 'FALL', 'FALLS', 'FANCY', 'FAR',
    'FARMER', 'FAST', 'FAWN', 'FEAST', 'FEED', 'FEN', 'FENCE', 'FENDER', 'FERN', 'FERRET', 'FERRY',
    'FETCH', 'FIBER', 'FIDDLE', 'FIERCE', 'FIFTY', 'FIG', 'FILM', 'FINCH', 'FIR', 'FIRE', 'FIRST',
    'FISHER', 'FIT', 'FIVE', 'FLAG', 'FLAME', 'FLARE', 'FLASH', 'FLASK', 'FLINT', 'FLIP', 'FLOAT',
    'FLOCK', 'FLUFFY', 'FLUTE', 'FLYER', 'FOAL', 'FOAM', 'FOG', 'FOGGY', 'FOLK', 'FOOD', 'FORD',
    'FOREST', 'FORK', 'FOX', 'FRAME', 'FRESH', 'FRESNO', 'FRISKY', 'FRONT', 'FROST', 'FROSTY', 'FROTH',
    'FRUIT', 'FUDGE', 'FUEL', 'FUNNEL', 'GADGET', 'GALAXY', 'GALE', 'GAME', 'GARNET', 'GAS', 'GATE',
    'GATOR', 'GEAR', 'GECKO', 'GEM', 'GENTLE', 'GIDDY', 'GIFT', 'GIZMO', 'GLAD', 'GLADE', 'GLASS',
    'GLIDE', 'GLIDER', 'GLOSS', 'GLOVE', 'GLOW', 'GLUE', 'GOAL', 'GOBLET', 'GOLD', 'GOLDEN', 'GOLF',
    'GOOD', 'GOOFY', 'GOPHER', 'GORGE', 'GRAIN', 'GRAND', 'GRANT', 'GRAPE', 'GRAPH', 'GRASS', 'GRAVEL',
    'GRAY', 'GREAT', 'GREEN', 'GRID', 'GRILL', 'GRIP', 'GRIT', 'GROTTO', 'GROUSE', 'GROVE', 'GROWL',
    'GUIDE', 'GUITAR', 'GULCH', 'GULF', 'GULLY', 'GUST', 'GUTSY', 'HAIL', 'HALO', 'HAMMER', 'HANDY',
    'HAPPY', 'HARBOR', 'HARDY', 'HARE', 'HARP', 'HATCH', 'HAUL', 'HAVEN', 'HAWK', 'HAZEL', 'HAZY',
    'HEAP', 'HEARTY', 'HEAT', 'HEDGE', 'HELENA', 'HELMET', 'HERBS', 'HERON', 'HIGH', 'HIKE', 'HIKER',
    'HILL', 'HINGE', 'HITCH', 'HOLLOW', 'HONEY', 'HOP', 'HORN', 'HORNET', 'HORSE', 'HOT', 'HOTEL',
    'HOVER', 'HUMBLE', 'HUMID', 'HUNT', 'HUNTER', 'HUSKY', 'HUT', 'IBIS', 'ICE', 'ICY', 'IDAHO',
    'IGLOO', 'INDIGO', 'INLET', 'INNER', 'IOWA', 'IRIS', 'IRON', 'ISLAND', 'ISLE', 'IVORY', 'IVY',
    'JACKAL', 'JACKET', 'JADE', 'JAGGED', 'JAGUAR', 'JAM', 'JASPER', 'JAZZ', 'JEEP', 'JERKY', 'JET',
    'JOB', 'JOCKEY', 'JOG', 'JOLLY', 'JOLT', 'JOY', 'JUICE', 'JUICY', 'JULY', 'JUMBO', 'JUMP', 'JUMPY',
    'JUNEAU', 'JUNGLE', 'KANSAS', 'KAYAK', 'KEEN', 'KEEPER', 'KETTLE', 'KHAKI', 'KIND', 'KING', 'KITE',
    'KIWI', 'KNEE', 'KNIFE', 'KNIGHT', 'KNOLL', 'KNOT', 'KOALA', 'LADDER', 'LAGOON', 'LAKE', 'LAMB',
    'LAMP', 'LANCE', 'LAND', 'LANE', 'LANKY', 'LARCH', 'LAREDO', 'LARGE', 'LASSO', 'LAST', 'LAZY',
    'LEAP', 'LEDGE', 'LEFT', 'LEGEND', 'LEMON', 'LEVEL', 'LIFE', 'LIFT', 'LIGHTS', 'LILAC', 'LILY',
    'LIMB', 'LIME', 'LIMES', 'LINE', 'LION', 'LIVELY', 'LIZARD', 'LLAMA', 'LOADER', 'LOCKET', 'LOCUST',
    'LOFTY', 'LOG', 'LONE', 'LONG', 'LOOP', 'LOTUS', 'LOUD', 'LOW', 'LOWER', 'LUCKY', 'LUNAR', 'LUNCH',
    'LUTE', 'LYNX', 'MAGNET', 'MAGPIE', 'MAINE', 'MALLET', 'MANGO', 'MANTIS', 'MAP', 'MAPLE', 'MARCH',
    'MARE', 'MARKER', 'MARLIN', 'MARMOT', 'MAROON', 'MARSH', 'MASON', 'MATCH', 'MEADOW', 'MELLOW',
    'MELON', 'MERRY', 'MESA', 'METEOR', 'MIGHTY', 'MILLER', 'MINER', 'MINK', 'MINT', 'MIST', 'MISTY',
    'MITTEN', 'MOAB', 'MOLE', 'MOON', 'MOOSE', 'MOSS', 'MOTH', 'MOTO', 'MOTOR', 'MOUNT', 'MOUSE',
    'MOVE', 'MUD', 'MUDDY', 'MUFFIN', 'MURAL', 'MUSIC', 'NACHO', 'NAIL', 'NARROW', 'NAVY', 'NEAR',
    'NEEDLE', 'NEON', 'NEST', 'NET', 'NEVADA', 'NEWT', 'NICKEL', 'NIFTY', 'NIMBLE', 'NOBLE', 'NOMAD',
    'NORTH', 'NOTCH', 'NOVA', 'NOZZLE', 'NUGGET', 'OAK', 'OASIS', 'OAT', 'OATS', 'OCEAN', 'OCELOT',
    'OHIO', 'OIL', 'OLD', 'OLIVE', 'ONION', 'ONYX', 'OPAL', 'OPEN', 'ORANGE', 'ORBIT', 'ORCHID',
    'OREGON', 'ORGAN', 'ORIOLE', 'OSPREY', 'OTTER', 'OURAY', 'OVAL', 'OVEN', 'OWL', 'OZONE', 'PADDLE',
    'PAIL', 'PALM', 'PAN', 'PANDA', 'PAPER', 'PARK', 'PARROT', 'PASS', 'PASTA', 'PATCH', 'PATH',
    'PEACH', 'PEAK', 'PEAR', 'PEARL', 'PEBBLE', 'PECAN', 'PEDAL', 'PENCIL', 'PEPPER', 'PEPPY', 'PERCH',
    'PETAL', 'PHOTO', 'PIANO', 'PICKLE', 'PIGEON', 'PIKE', 'PILLOW', 'PILOT', 'PINE', 'PISTON',
    'PIZZA', 'PLAIN', 'PLANE', 'PLANET', 'PLANK', 'PLANT', 'PLAZA', 'PLIERS', 'PLOT', 'PLOW', 'PLUCKY',
    'PLUM', 'POCKET', 'POEM', 'POET', 'POINT', 'POLAR', 'POLE', 'POLITE', 'POLKA', 'POND', 'PONY',
    'POPLAR', 'POPPY', 'PORTER', 'POSSUM', 'POST', 'POT', 'POTATO', 'POTTER', 'POUND', 'POWER',
    'PRINT', 'PRIZE', 'PROUD', 'PROWL', 'PULLEY', 'PULSE', 'PUMA', 'PUP', 'PUPPY', 'PURPLE', 'PYTHON',
    'QUAD', 'QUAIL', 'QUAKE', 'QUARTZ', 'QUASAR', 'QUICK', 'QUIET', 'QUILL', 'QUILT', 'QUIRKY',
    'QUIVER', 'QUOTE', 'RABBIT', 'RACE', 'RACER', 'RACING', 'RACK', 'RADAR', 'RADIO', 'RAFT', 'RAIL',
    'RAIN', 'RAINY', 'RAKE', 'RALLY', 'RAM', 'RAMBLE', 'RAMP', 'RANCH', 'RANGE', 'RANGER', 'RANK',
    'RAPID', 'RAPIDS', 'RAPTOR', 'RAVEN', 'RAVINE', 'REACH', 'RED', 'REED', 'REEF', 'RELAX', 'RENO',
    'RHINO', 'RIBBON', 'RICE', 'RICH', 'RIDE', 'RIDER', 'RIDGE', 'RIDING', 'RIG', 'RIM', 'RISE',
    'RIVER', 'RIVET', 'ROAD', 'ROAM', 'ROAMER', 'ROAST', 'ROBE', 'ROBIN', 'ROCK', 'ROCKER', 'ROCKET',
    'ROCKY', 'RODEO', 'ROOF', 'ROOKIE', 'ROPE', 'ROSE', 'ROSY', 'ROUND', 'ROUTE', 'ROVE', 'ROVER',
    'ROVING', 'ROYAL', 'RUBY', 'RUGGED', 'RUST', 'RUSTIC', 'RUSTY', 'SADDLE', 'SAFARI', 'SAGE', 'SAIL',
    'SAILOR', 'SALAD', 'SALMON', 'SALSA', 'SALT', 'SAND', 'SANDAL', 'SANDY', 'SASSY', 'SATIN', 'SAW',
    'SCALE', 'SCARF', 'SCOOP', 'SCOPE', 'SCORE', 'SCOUT', 'SCRAP', 'SCRUB', 'SCUBA', 'SEAL', 'SEDAN',
    'SEDONA', 'SENTRY', 'SEVEN', 'SHADE', 'SHADY', 'SHAGGY', 'SHALE', 'SHAPE', 'SHARE', 'SHARK',
    'SHARP', 'SHEEP', 'SHEET', 'SHELF', 'SHELL', 'SHERPA', 'SHINE', 'SHINY', 'SHIP', 'SHOAL', 'SHOCK',
    'SHOP', 'SHORE', 'SHOUT', 'SHOVEL', 'SIERRA', 'SIGN', 'SILENT', 'SILK', 'SILKY', 'SILLY', 'SILVER',
    'SIMPLE', 'SIREN', 'SKATE', 'SKIER', 'SKIES', 'SKIP', 'SKIS', 'SKUNK', 'SKY', 'SLATE', 'SLED',
    'SLEEK', 'SLEEP', 'SLICE', 'SLIDE', 'SLOPE', 'SLOTH', 'SLUSH', 'SMALL', 'SMELT', 'SMILE', 'SMITH',
    'SMOKE', 'SMOKY', 'SMOOTH', 'SNACK', 'SNAIL', 'SNAP', 'SNAPPY', 'SNOUT', 'SNOW', 'SNOWY', 'SNUG',
    'SOAR', 'SOCKET', 'SOLAR', 'SOLID', 'SOLO', 'SONIC', 'SONORA', 'SOUP', 'SOUTH', 'SPARK', 'SPARKY',
    'SPEAK', 'SPEED', 'SPEEDY', 'SPICY', 'SPIDER', 'SPIGOT', 'SPINY', 'SPIRE', 'SPOKE', 'SPOOL',
    'SPOON', 'SPORT', 'SPOT', 'SPRAY', 'SPRING', 'SPRINT', 'SPRUCE', 'SPRY', 'SPUNKY', 'SQUAD',
    'SQUALL', 'SQUID', 'STACK', 'STAFF', 'STAGE', 'STAMP', 'STAND', 'STAR', 'STARK', 'START', 'STATE',
    'STEADY', 'STEAK', 'STEAM', 'STEEL', 'STEEP', 'STEM', 'STEP', 'STEPPE', 'STICK', 'STILL', 'STING',
    'STIR', 'STOCK', 'STOMP', 'STONE', 'STONY', 'STOP', 'STORK', 'STORM', 'STORMY', 'STOUT', 'STOVE',
    'STRAP', 'STRAW', 'STRAY', 'STREAM', 'STRIDE', 'STRONG', 'STUFF', 'STURDY', 'SUGAR', 'SUMMIT',
    'SUN', 'SUNNY', 'SUPER', 'SURF', 'SURGE', 'SUSHI', 'SWAMP', 'SWAN', 'SWARM', 'SWEEP', 'SWEET',
    'SWELL', 'SWEPT', 'SWERVE', 'SWIFT', 'SWIM', 'SWING', 'SWIRL', 'SWITCH', 'SWOOP', 'SYRUP', 'TACO',
    'TAHOE', 'TAILOR', 'TALL', 'TALON', 'TAN', 'TANGO', 'TANK', 'TANNER', 'TAOS', 'TAPIR', 'TARP',
    'TASSEL', 'TASTE', 'TASTY', 'TEAL', 'TELLER', 'TENDER', 'TENT', 'TEXAS', 'THAW', 'THORN', 'THUMB',
    'THYME', 'TIDAL', 'TIDE', 'TIDY', 'TIGER', 'TIMBER', 'TIMID', 'TIN', 'TINKER', 'TINY', 'TIRE',
    'TITAN', 'TOAD', 'TOAST', 'TOASTY', 'TOPAZ', 'TORCH', 'TOUCAN', 'TOUGH', 'TOW', 'TOWER', 'TRACE',
    'TRACK', 'TRADE', 'TRADER', 'TRAIL', 'TRAIN', 'TRAP', 'TREAD', 'TREE', 'TREK', 'TRIAL', 'TRIBE',
    'TRICK', 'TRIO', 'TRIPLE', 'TROPHY', 'TROT', 'TROUT', 'TROWEL', 'TRUCK', 'TRUE', 'TRUNK', 'TRUSTY',
    'TRY', 'TUBA', 'TUCSON', 'TULIP', 'TUNA', 'TUNDRA', 'TUNNEL', 'TURBO', 'TURF', 'TURKEY', 'TURTLE',
    'TUSK', 'TWIN', 'TWIST', 'URBAN', 'UTAH', 'UTV', 'VAIL', 'VALLEY', 'VALVE', 'VAPOR', 'VAST',
    'VAULT', 'VIOLET', 'VIOLIN', 'VIPER', 'VIVID', 'VOLT', 'VORTEX', 'WACKY', 'WADE', 'WAFFLE',
    'WAGON', 'WAKE', 'WALK', 'WALLET', 'WALNUT', 'WALRUS', 'WAND', 'WANDER', 'WARM', 'WASP', 'WATCH',
    'WATER', 'WAVE', 'WAVY', 'WEASEL', 'WEAVER', 'WEST', 'WET', 'WHALE', 'WHEAT', 'WHEEL', 'WHITE',
    'WHOOP', 'WIDE', 'WILD', 'WILLOW', 'WINCH', 'WIND', 'WINDY', 'WING', 'WISPY', 'WITTY', 'WOK',
    'WOLF', 'WOMBAT', 'WOOD', 'WOODS', 'WOOL', 'WREN', 'WRENCH', 'WRIST', 'YACHT', 'YAK', 'YARD',
    'YEAR', 'YEAST', 'YELLOW', 'YIELD', 'YOGA', 'YOUNG', 'YUCCA', 'YUKON', 'ZANY', 'ZEBRA', 'ZEPHYR',
    'ZESTY', 'ZIGZAG', 'ZINC', 'ZIPPER', 'ZIPPY', 'ZONE', 'ZOOM', 'ZULU'
    -- ride-code-words:end
  ]::text[];
$$;

-- A code with everything but letters and numbers taken out, in capitals: how a typed code is
-- matched when it isn't exact (RED FOX TRAIL, redfoxtrail and Red-Fox-Trail are all REDFOXTRAIL).
create or replace function ride_code_key(p_code text) returns text
language sql immutable parallel safe as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

create index if not exists rides_invite_code_key_idx on rides (ride_code_key(invite_code));

-- A fresh three-word ride code that no ride uses (exactly or once dashes are ignored) and that
-- passes the share code rules. Falls back to the old 8-character code if it ever can't find one.
create or replace function new_ride_code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare
  v_words text[] := ride_code_words();
  v_n bigint := array_length(v_words, 1);
  v_b bytea;
  v_i int[];
  v_code text;
begin
  for attempt in 1..30 loop
    v_b := extensions.gen_random_bytes(12);
    v_i := array[]::int[];
    for k in 0..2 loop
      v_i := v_i || (1 + ((get_byte(v_b, 4 * k)::bigint * 16777216 + get_byte(v_b, 4 * k + 1) * 65536
                           + get_byte(v_b, 4 * k + 2) * 256 + get_byte(v_b, 4 * k + 3)) % v_n))::int;
    end loop;
    continue when v_i[1] = v_i[2] or v_i[2] = v_i[3] or v_i[1] = v_i[3];
    v_code := v_words[v_i[1]] || '-' || v_words[v_i[2]] || '-' || v_words[v_i[3]];
    continue when share_code_problem(v_code) is not null;
    continue when exists (select 1 from rides where invite_code = v_code or ride_code_key(invite_code) = ride_code_key(v_code));
    return v_code;
  end loop;
  loop
    v_code := upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 8));
    exit when not exists (select 1 from rides where invite_code = v_code);
  end loop;
  return v_code;
end;
$$;

-- New rides (from every app build, the website and the server) get a three-word code. A code the
-- organizer typed still wins: the default only fills an empty one.
alter table rides alter column invite_code set default new_ride_code();

-- Open a ride from a code someone typed or a link. Exact first (what it always did), then the
-- forgiving matches. Only ever one ride; a live or upcoming ride wins over an old one.
create or replace function ride_preview(p_code text)
returns setof rides
language plpgsql stable security definer set search_path = public as $$
declare
  v_exact text := upper(btrim(coalesce(p_code, '')));
  v_dashed text := btrim(regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]+', '-', 'g'), '-');
  v_key text := ride_code_key(p_code);
  v_hex text;
begin
  return query select * from rides where invite_code = v_exact limit 1;
  if found then return; end if;
  if v_dashed <> v_exact then
    return query select * from rides where invite_code = v_dashed limit 1;
    if found then return; end if;
  end if;
  if length(v_key) < 6 then return; end if;
  return query select * from rides r where ride_code_key(r.invite_code) = v_key
    order by (r.status in ('scheduled', 'live')) desc, r.created_at desc limit 1;
  if found then return; end if;
  -- Old made codes are 0-9 and A-F, so an O, I or L typed in one was a 0 or a 1.
  v_hex := translate(v_key, 'OIL', '011');
  if v_hex <> v_key and v_hex ~ '^[0-9A-F]{8}$' then
    return query select * from rides where invite_code = v_hex limit 1;
  end if;
end;
$$;
grant execute on function ride_preview(text) to anon, authenticated;

-- Admin > Rides > Reset Invite Code hands out a three-word code too.
create or replace function admin_reset_ride_code(p_id uuid, p_reason text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_old text;
  v_code text;
begin
  perform require_admin();
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'a reason is required'; end if;
  select invite_code into v_old from rides where id = p_id for update;
  if v_old is null then raise exception 'ride not found'; end if;
  v_code := new_ride_code();
  update rides set invite_code = v_code where id = p_id;
  perform log_admin_action('ride.reset_code', 'ride', p_id::text,
    jsonb_build_object('invite_code', v_old), jsonb_build_object('invite_code', v_code, 'reason', btrim(p_reason)));
  return v_code;
end;
$$;

