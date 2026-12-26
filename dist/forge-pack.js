// FORGE: four original processors filling gaps in Studio's rack. They are modelled on
// how classic third-party studio plug-ins behave (no DAW stock plug-in as reference),
// with WarLike names, panels and DSP; no vendor code, names or assets.
// - FORGE PUNCH  : level-independent transient designer (Attack ±15 dB, Sustain ±24 dB,
//                  output −20…+6 dB), the classic two-knob differential-envelope design.
// - FORGE BANDS  : three-band compressor with free crossovers and per-band threshold,
//                  ratio and gain, as in modern multiband dynamics plug-ins.
// - FORGE CRUSH  : "level destroyer" compressor: Crush drives a brick-wall gain-reduction
//                  stage with level-dependent release, Crunch adds makeup and transistor
//                  grit, Darkness low-passes, fast/slow release, Mix for parallel use.
// - FORGE TREMOR : tempo-synced rhythmic tremolo: Depth, Rate (musical divisions),
//                  Shape, Groove (shuffle ↔ swing), Feel (rush ↔ drag), Accent, Width.
// - FORGE RIDE   : automatic level rider (the classic vocal-rider plug-in idea): moves the
//                  gain toward a Target within a Range, only while the signal is above
//                  Sensitivity, zero latency, no compression artefacts.
// - FORGE LOW    : psychoacoustic bass: harmonics of the bass below Frequency so an 808 or
//                  a sub stays audible on phones and laptops (missing-fundamental effect).
// - FORGE CLIP   : oversampled clipper (the StandardCLIP / KClip family used on 808s, drum
//                  buses and masters): Drive into a Ceiling with a Hard→Soft knee.
// - FORGE CLEAN  : adaptive broadband noise reduction (one-knob vocal denoisers such as
//                  NS1, RX Voice De-noise): STFT, minimum-statistics noise floor, smoothed
//                  Wiener-style gains. 1024-sample latency, compensated by the mixer.
// - FORGE LOFI   : retro colour (the RC-20 / Decimort idea): Noise, Wobble (wow + flutter),
//                  Distort, Bits / Rate reduction and Tone, for lo-fi and rage textures.
// - FORGE FLANGE : stereo flanger with feedback (classic MetaFlanger-style): Rate, Depth,
//                  Delay, Feedback ±, Spread between channels.
// - FORGE INFLATE: loudness "inflator" curve (the Oxford Inflator idea): Effect raises the
//                  perceived level without a compressor's envelope, Curve shapes the knee,
//                  Clip 0 dB holds the output at full scale.
// - FORGE OTT    : three-band upward + downward compressor (the Xfer OTT idea used all over
//                  rage, hyperpop and EDM): Depth, Time, Upward / Downward amounts, per-band
//                  output, In / Out gain. Squashes the dynamics and pulls up the detail.
// - FORGE ALTER  : pitch and formant moved independently (the Little AlterBoy idea): deep or
//                  high voice layers that keep (or change) their timbre, gender/character
//                  shifts with the note unchanged. Phase vocoder + cepstral envelope.
// - FORGE TUNE   : pitch correction to a key/scale (the Auto-Tune idea) with TD-PSOLA, which
//                  keeps the voice's formants: Retune 0 ms = the hard, robotic rap/rage tune,
//                  slower = natural correction. YIN detection, 80–900 Hz.
const c=(key,name,min,max,step,def,unit='')=>({key,name,min,max,step,default:def,unit});
const fx=(name,subtitle,description,controls)=>({name,subtitle,description,pack:'forge',color:'#d08a4e',defaultEnabled:false,engraving:name.split(' ')[1],controls});
export const TREMOR_RATES=[[16,'4 mes.'],[8,'2 mes.'],[4,'1 mes.'],[2,'1/2'],[1,'1/4'],[.5,'1/8'],[.25,'1/16'],[2/3,'1/4 T'],[1/3,'1/8 T'],[1/6,'1/16 T']];
export const HEAT_STYLES=['Tube','Tape','Transistor','Fuzz'];
export const TREMOR_SHAPES=['Sine','Triangle','Square','Saw ↓','Saw ↑','Pulse'];
export const FORGE_EFFECTS={
 forgepunch:fx('FORGE PUNCH','TRANSIENT DESIGNER','Façonne l’attaque et le maintien sans seuil : le traitement suit l’enveloppe du son quel que soit son niveau. Plus d’attaque pour faire claquer une caisse claire, moins de sustain pour retirer la pièce ou le repisse.',[
  c('attack','Attack',-15,15,.5,0,'dB'),c('sustain','Sustain',-24,24,.5,0,'dB'),c('output','Output',-20,6,.5,0,'dB'),c('mix','Mix',0,1,.01,1,'%')]),
 forgebands:fx('FORGE BANDS','MULTIBAND DYNAMICS','Compresseur trois bandes à filtres de séparation Linkwitz-Riley 24 dB/oct, dont la somme est plate quand rien ne compresse. Chaque bande a son seuil, son ratio et son gain.',[
  c('lowX','Crossover bas',40,800,5,180,'Hz'),c('highX','Crossover haut',1000,12000,50,3200,'Hz'),
  c('lowThreshold','Low threshold',-60,0,.5,-18,'dB'),c('lowRatio','Low ratio',1,20,.1,2.5,':1'),c('lowGain','Low gain',-12,12,.25,0,'dB'),
  c('midThreshold','Mid threshold',-60,0,.5,-18,'dB'),c('midRatio','Mid ratio',1,20,.1,2,':1'),c('midGain','Mid gain',-12,12,.25,0,'dB'),
  c('highThreshold','High threshold',-60,0,.5,-20,'dB'),c('highRatio','High ratio',1,20,.1,2,':1'),c('highGain','High gain',-12,12,.25,0,'dB'),
  c('attack','Attack',.1,100,.1,10,'ms'),c('release','Release',10,1000,5,150,'ms'),c('mix','Mix',0,1,.01,1,'%'),c('output','Output',-12,12,.25,0,'dB')]),
 forgecrush:fx('FORGE CRUSH','LEVEL DESTROYER','Compression extrême et grain de transistor pour batteries énormes, boucles sales ou un halo vintage à petite dose. Crush pousse l’étage de réduction de gain, Crunch rajoute du gain et de la saturation, Darkness arrondit les aigus.',[
  c('crush','Crush',0,1,.01,.35,'%'),c('crunch','Crunch',0,1,.01,.3,'%'),c('darkness','Darkness',0,1,.01,.2,'%'),c('release','Release',0,1,1,0,'release2'),c('mix','Mix',0,1,.01,1,'%'),c('output','Output',-24,6,.5,-6,'dB')]),
 forgetremor:fx('FORGE TREMOR','RHYTHMIC TREMOLO','Trémolo calé sur le tempo du morceau : du trémolo d’ampli au découpage rythmique. Groove ajoute shuffle ou swing, Feel fait pousser ou traîner, Accent renforce le premier temps, Width décale gauche et droite.',[
  c('depth','Depth',0,1,.01,.6,'%'),c('rate','Rate',0,TREMOR_RATES.length-1,1,5,'tdiv'),c('shape','Shape',0,TREMOR_SHAPES.length-1,1,0,'tshape'),c('groove','Groove',-1,1,.05,0,'groove'),c('feel','Feel',-20,20,1,0,'ms'),c('accent','Accent',0,1,.01,0,'%'),c('width','Width',0,1,.01,0,'%'),c('output','Output',-12,12,.25,0,'dB')]),
 forgeheat:fx('FORGE HEAT','MULTIBAND SATURATION','Saturation deux bandes : chaque bande a son style (Tube, Tape, Transistor, Fuzz), son drive et son niveau, pour chauffer le bas sans boue ou faire mordre le haut sans abîmer le grave. Presence sculpte les harmoniques aiguës, Mix permet le parallèle.',[
  c('crossover','Crossover',80,5000,10,600,'Hz'),c('lowStyle','Low style',0,3,1,0,'hstyle'),c('lowDrive','Low drive',0,30,.5,6,'dB'),c('lowLevel','Low level',-18,6,.25,0,'dB'),
  c('highStyle','High style',0,3,1,1,'hstyle'),c('highDrive','High drive',0,30,.5,6,'dB'),c('highLevel','High level',-18,6,.25,0,'dB'),c('presence','Presence',-12,12,.5,0,'dB'),c('mix','Mix',0,1,.01,1,'%'),c('output','Output',-18,6,.25,0,'dB')]),
 forgeshards:fx('FORGE SHARDS','GRANULAR PITCH ECHO','Écho granulaire : le son est découpé en fragments (Splice), transposés (Pitch), joués à l’endroit ou à l’envers, retardés (Delay) et recyclés (Recycle) pour des spirales qui montent ou descendent.',[
  c('pitch','Pitch',-24,24,1,12,'st'),c('splice','Splice',20,1500,5,350,'ms'),c('delay','Delay',0,2000,5,0,'ms'),c('recycle','Recycle',0,.9,.01,.25,'%'),c('reverse','Reverse',0,1,1,1,'direction'),c('mix','Mix',0,1,.01,.3,'%'),c('output','Output',-12,6,.25,0,'dB')]),
 forgeride:fx('FORGE RIDE','LEVEL RIDER','Pousse ou baisse automatiquement le fader pour garder la voix (ou une basse, un dialogue) au niveau Target, comme un ingé qui suit le texte au fader. Rien ne bouge sous le seuil Sensitivity (respirations, silences). Range limite la course, Speed règle la réactivité. Aucune compression, aucune latence.',[
  c('target','Target',-40,0,.5,-18,'dB'),c('rangeUp','Range +',0,12,.5,6,'dB'),c('rangeDown','Range −',0,12,.5,6,'dB'),c('sensitivity','Sensitivity',-70,-20,1,-45,'dB'),c('speed','Speed',0,1,.01,.5,'%'),c('output','Output',-12,12,.25,0,'dB')]),
 forgelow:fx('FORGE LOW','PSYCHOACOUSTIC BASS','Génère les harmoniques de la basse sous Frequency : l’oreille reconstitue la fondamentale, et le 808 ou la sub restent audibles sur téléphone et ordinateur portable. Harmonics dose l’effet, Original règle la vraie basse (à baisser pour gagner de la marge), Character choisit des harmoniques paires (rondes) ou impaires (mordantes).',[
  c('frequency','Frequency',40,250,1,90,'Hz'),c('harmonics','Harmonics',-24,12,.25,-6,'dB'),c('original','Original',-24,6,.25,0,'dB'),c('character','Character',0,1,.01,.35,'%'),c('output','Output',-12,6,.25,0,'dB')]),
 forgeclip:fx('FORGE CLIP','OVERSAMPLED CLIPPER','Écrête les crêtes au plafond Ceiling sans temps d’attaque ni de relâchement : un 808 ou une caisse claire gagnent du volume sans pompage. Drive pousse dans le clip, Shape va du clip dur (net, agressif) au genou doux (plus rond). Suréchantillonné ×4 contre l’aliasing.',[
  c('drive','Drive',0,24,.25,3,'dB'),c('ceiling','Ceiling',-12,0,.1,-1,'dB'),c('shape','Shape',0,1,.01,.25,'%'),c('mix','Mix',0,1,.01,1,'%'),c('output','Output',-12,6,.25,0,'dB')]),
 forgeclean:fx('FORGE CLEAN','NOISE REDUCTION','Réduit le souffle de fond d’une prise faite à la maison (ventilation, préampli, pièce) : le plancher de bruit est appris en continu, puis atténué bande par bande pendant que la voix passe. Reduction règle la quantité, Sensitivity le seuil au-dessus du bruit, Smooth évite les artefacts « gazouillants ». Apprentissage « Figé » garde le profil de bruit appris jusque-là : à régler pendant un passage où l’on n’entend que le bruit, pour ne pas atténuer un pad ou une note tenue. Latence 1024 échantillons, compensée.',[
  c('reduction','Reduction',0,30,.5,12,'dB'),c('sensitivity','Sensitivity',-6,12,.5,3,'dB'),c('smooth','Smooth',0,1,.01,.5,'%'),c('learn','Apprentissage',0,1,1,0,'learn'),c('output','Output',-12,6,.25,0,'dB')]),
 forgelofi:fx('FORGE LOFI','RETRO COLOR','Couleur rétro : souffle de cassette ou craquements, pleurage et scintillement (Wobble), distorsion, réduction de bits et d’échantillonnage, filtre Tone. Pour les instrus lo-fi, les mélodies rage abîmées et les voix « vieille radio ».',[
  c('noise','Noise',0,1,.01,.2,'%'),c('crackle','Crackle',0,1,.01,0,'%'),c('wobble','Wobble',0,1,.01,.3,'%'),c('distort','Distort',0,1,.01,.15,'%'),c('bits','Bits',4,16,1,16,'bit'),c('downsample','Downsample',1,16,1,1,'×'),c('tone','Tone',800,20000,10,12000,'Hz'),c('mix','Mix',0,1,.01,1,'%'),c('output','Output',-12,6,.25,0,'dB')]),
 forgeflange:fx('FORGE FLANGE','STEREO FLANGER','Flanger stéréo à retour : un retard très court modulé crée le balayage « avion » classique. Feedback positif ou négatif change le timbre, Spread décale gauche et droite pour un effet large.',[
  c('rate','Rate',.02,10,.01,.25,'Hz'),c('depth','Depth',0,1,.01,.7,'%'),c('delay','Delay',.3,10,.05,2,'ms'),c('feedback','Feedback',-.95,.95,.01,.5,'%'),c('spread','Spread',0,180,1,90,'°'),c('mix','Mix',0,1,.01,.5,'%'),c('output','Output',-12,6,.25,0,'dB')]),
 forgeinflate:fx('FORGE INFLATE','LOUDNESS INFLATOR','Gonfle le niveau perçu par une courbe de transfert sans enveloppe : les passages moyens montent, les crêtes restent sous 0 dB. Effect dose, Curve rend le genou plus dur ou plus doux, Clip 0 dB empêche tout dépassement. Sur un master ou un bus batterie, à petite dose.',[
  c('input','Input',-12,12,.25,0,'dB'),c('effect','Effect',0,1,.01,.5,'%'),c('curve','Curve',-50,50,1,0,''),c('clip','Clip 0 dB',0,1,1,1,'onoff'),c('output','Output',-12,0,.25,0,'dB')]),
 forgeott:fx('FORGE OTT','UPWARD / DOWNWARD MULTIBAND','Compression trois bandes vers le haut ET vers le bas : les crêtes sont écrasées, les détails faibles (souffle, queues, harmoniques) remontent. Le son devient dense, brillant et « en avant », signature des voix et synthés rage et hyperpop. Depth dose, Time règle la vitesse, Upward / Downward la part de chaque sens.',[
  c('depth','Depth',0,1,.01,.4,'%'),c('time','Time',0,1,.01,.3,'%'),c('upward','Upward',0,1,.01,1,'%'),c('downward','Downward',0,1,.01,1,'%'),
  c('lowGain','Low',-12,12,.25,0,'dB'),c('midGain','Mid',-12,12,.25,0,'dB'),c('highGain','High',-12,12,.25,0,'dB'),c('input','In gain',-12,12,.25,0,'dB'),c('output','Out gain',-12,6,.25,0,'dB')]),
 forgealter:fx('FORGE ALTER','PITCH + FORMANT','Change la hauteur et le timbre de la voix séparément. Pitch seul monte ou descend la note en gardant la voix naturelle ; Formant seul rend la voix plus grave/ronde ou plus fine/aiguë sans changer la note. Les deux ensemble donnent les voix graves ou « petite voix » des ad-libs. Latence 2048 échantillons, compensée.',[
  c('pitch','Pitch',-12,12,.1,0,'st'),c('formant','Formant',-12,12,.1,0,'st'),c('mix','Mix',0,1,.01,1,'%'),c('output','Output',-12,6,.25,0,'dB')]),
 forgetune:fx('FORGE TUNE','PITCH CORRECTION','Corrige la justesse de la voix vers la gamme choisie. Retune à 0 ms donne l’effet autotune dur des voix rap, rage et trap ; 20 à 60 ms une correction plus naturelle. La correction se fait par périodes de la voix (PSOLA), ce qui garde son timbre. Key et Scale suivent par défaut la tonalité de la session (barre de transport). Les consonnes et les souffles passent sans traitement. Latence ≈ 43 ms, compensée.',[
  c('key','Key',0,12,1,12,'tkey'),c('scale','Scale',0,3,1,3,'tscale'),c('speed','Retune',0,400,1,0,'ms'),c('amount','Amount',0,1,.01,1,'%'),c('mix','Mix',0,1,.01,1,'%'),c('output','Output',-12,6,.25,0,'dB')])
};
// FORGE AUTOKEY only reads the track's audio (tempo and key): the signal passes through unchanged.
FORGE_EFFECTS.forgekey=fx('FORGE AUTOKEY','KEY + BPM DETECTOR','Lit le tempo et la tonalité de l’instrumental posé sur la piste, à appliquer à la session d’un clic. Le son n’est pas modifié.',[c('length','Analyse',15,180,5,75,'s')]);
// Hardware engravings are six characters at most.
export const FORGE_PRESETS={
 forgepunch:[['Caisse qui claque',{attack:8,sustain:-4,output:-2}],['Kick serré',{attack:5,sustain:-10,output:0}],['Room retirée',{attack:0,sustain:-14,output:2}],['Overheads ouverts',{attack:-3,sustain:8,output:-4}],['Guitare acoustique douce',{attack:-6,sustain:2,output:1}],['808 plus long',{attack:0,sustain:9,output:-5}]],
 forgebands:[['Bus batterie',{lowThreshold:-20,lowRatio:3,midThreshold:-16,midRatio:2,highThreshold:-22,highRatio:2.5}],['Voix dure apprivoisée',{lowX:250,highX:4500,lowThreshold:-24,lowRatio:2,midThreshold:-30,midRatio:3,highThreshold:-32,highRatio:4,highGain:-1}],['Basse tenue',{lowX:120,highX:1500,lowThreshold:-22,lowRatio:4,midThreshold:-18,midRatio:2,midGain:1}],['Master léger',{lowThreshold:-14,lowRatio:1.6,midThreshold:-14,midRatio:1.4,highThreshold:-16,highRatio:1.5,attack:20,release:250}],['De-mud',{lowX:300,highX:6000,lowThreshold:-26,lowRatio:3,lowGain:-1.5}]],
 forgecrush:[['Pièce énorme',{crush:.7,crunch:.45,darkness:.35,release:1,mix:.55,output:-8}],['Boucle sale',{crush:.85,crunch:.7,darkness:.5,release:0,mix:1,output:-12}],['Halo vintage',{crush:.25,crunch:.15,darkness:.25,release:1,mix:.3,output:-3}],['Gating extrême',{crush:1,crunch:.6,darkness:.1,release:0,mix:1,output:-14}],['Voix grésillante',{crush:.45,crunch:.55,darkness:.6,release:0,mix:.4,output:-6}]],
 forgetremor:[['Trémolo d’ampli',{depth:.45,rate:5,shape:0}],['Découpe 1/16',{depth:1,rate:6,shape:2}],['Pulsation swing',{depth:.8,rate:5,shape:5,groove:.5}],['Pompe sidechain',{depth:.75,rate:4,shape:3,accent:.2}],['Pan Rhodes',{depth:.5,rate:4,shape:0,width:1}],['Triolets hachés',{depth:.9,rate:8,shape:2,feel:-6}]]
};
FORGE_PRESETS.forgeheat=[['Chaleur à lampes',{lowStyle:0,lowDrive:6,highStyle:0,highDrive:4,mix:1}],['Basse qui grogne',{crossover:200,lowStyle:2,lowDrive:14,lowLevel:-4,highStyle:1,highDrive:2}],['Voix qui mord',{crossover:1800,lowStyle:1,lowDrive:3,highStyle:2,highDrive:12,highLevel:-3,presence:2,mix:.6}],['Batterie bande',{lowStyle:1,lowDrive:9,highStyle:1,highDrive:8,mix:.8,output:-3}],['Fuzz parallèle',{lowStyle:3,lowDrive:20,highStyle:3,highDrive:22,mix:.3,output:-4}]];
FORGE_PRESETS.forgeshards=[['Échos cristallins',{pitch:12,splice:600,delay:0,recycle:.45,reverse:1,mix:.35}],['Spirale descendante',{pitch:-12,splice:500,recycle:.6,reverse:0,mix:.3}],['Halo de quinte',{pitch:7,splice:180,recycle:.2,reverse:0,mix:.2}],['Reverse voix',{pitch:0,splice:900,delay:150,recycle:.25,reverse:1,mix:.4}],['Paillettes',{pitch:24,splice:80,recycle:.35,reverse:1,mix:.18}]];
FORGE_PRESETS.forgeride=[['Voix lead',{target:-18,rangeUp:6,rangeDown:6,sensitivity:-45,speed:.5}],['Rap rapide',{target:-16,rangeUp:4,rangeDown:8,sensitivity:-40,speed:.8}],['Ballade douce',{target:-20,rangeUp:8,rangeDown:4,sensitivity:-50,speed:.25}],['Podcast / dialogue',{target:-20,rangeUp:10,rangeDown:10,sensitivity:-50,speed:.4}],['Basse régulière',{target:-16,rangeUp:4,rangeDown:4,sensitivity:-42,speed:.35}]];
FORGE_PRESETS.forgelow=[['808 sur téléphone',{frequency:80,harmonics:-3,original:0,character:.3}],['Sub plus propre (marge)',{frequency:70,harmonics:-2,original:-6,character:.2}],['Basse qui mord',{frequency:140,harmonics:-4,original:0,character:.75}],['Kick rond',{frequency:100,harmonics:-8,original:0,character:.1}],['Discret (mix)',{frequency:90,harmonics:-12,original:0,character:.35}]];
FORGE_EFFECTS.forgeinflate.engraving='INFLAT';
FORGE_EFFECTS.forgekey.engraving='KEYBPM';
FORGE_PRESETS.forgekey=[['Standard',{length:75}],['Rapide',{length:30}],['Courte boucle',{length:15}],['Morceau long',{length:120}],['Maximum',{length:180}]];
FORGE_PRESETS.forgeclip=[['808 qui tape',{drive:6,ceiling:-1,shape:.15}],['Caisse claire',{drive:4,ceiling:-2,shape:.05}],['Bus batterie',{drive:3,ceiling:-1,shape:.35}],['Master doux',{drive:1.5,ceiling:-.3,shape:.7}],['Rage saturé',{drive:14,ceiling:-3,shape:0,output:-2}]];
FORGE_PRESETS.forgeclean=[['Voix maison',{reduction:12,sensitivity:3,smooth:.5}],['Souffle léger',{reduction:6,sensitivity:2,smooth:.6}],['Ventilation forte',{reduction:20,sensitivity:6,smooth:.7}],['Dialogue / podcast',{reduction:15,sensitivity:4,smooth:.55}],['Guitare acoustique',{reduction:8,sensitivity:1,smooth:.75}]];
FORGE_PRESETS.forgelofi=[['Cassette',{noise:.3,wobble:.35,distort:.15,tone:9000}],['Vinyle craquant',{noise:.15,crackle:.5,wobble:.15,tone:11000}],['Rage abîmé',{noise:.1,wobble:.55,distort:.45,bits:10,downsample:2,tone:14000}],['Radio AM',{noise:.2,distort:.35,bits:8,downsample:4,tone:3500}],['8-bit',{noise:0,wobble:0,distort:0,bits:6,downsample:6,tone:16000}]];
FORGE_PRESETS.forgeflange=[['Avion classique',{rate:.15,depth:.8,delay:2.5,feedback:.6,mix:.5}],['Flanger négatif',{rate:.3,depth:.7,delay:1.5,feedback:-.7,mix:.5}],['Doux et large',{rate:.1,depth:.5,delay:4,feedback:.2,spread:180,mix:.35}],['Métallique',{rate:2,depth:.4,delay:.8,feedback:.85,mix:.45}],['Hi-hats qui tournent',{rate:.5,depth:.9,delay:1.2,feedback:.4,spread:120,mix:.6}]];
FORGE_PRESETS.forgeinflate=[['Master léger',{effect:.3,curve:0,clip:1}],['Bus batterie',{effect:.6,curve:20,clip:1}],['808 plein',{input:2,effect:.7,curve:-20,clip:1,output:-1}],['Voix présente',{effect:.35,curve:10,clip:1}],['Maximum',{input:3,effect:1,curve:30,clip:1,output:-.5}]];
FORGE_PRESETS.forgeott=[['Classique 40 %',{depth:.4}],['Voix rage dense',{depth:.35,time:.2,upward:.8,downward:1,highGain:1.5,output:-1}],['Synthé hyperpop',{depth:.7,time:.15,input:2,output:-3}],['808 et basses',{depth:.3,time:.5,upward:.4,downward:1,highGain:-3}],['Doux sur le master',{depth:.12,time:.6,upward:.6,downward:.8}],['Écrasé à 100 %',{depth:1,time:.1,output:-4}]];
FORGE_PRESETS.forgealter=[['Voix grave naturelle',{pitch:-5,formant:0}],['Voix grave et sombre',{pitch:-7,formant:-3}],['Ad-lib aigu naturel',{pitch:7,formant:0}],['Petite voix (écureuil)',{pitch:7,formant:5}],['Même note, voix plus grave',{pitch:0,formant:-4}],['Même note, voix plus fine',{pitch:0,formant:4}],['Doublage octave basse',{pitch:-12,formant:0,mix:.4}]];
FORGE_PRESETS.forgetune=[['Autotune dur (rap / rage)',{speed:0,amount:1}],['Trap moderne',{speed:12,amount:1}],['Naturel',{speed:45,amount:.85}],['Très léger',{speed:120,amount:.6}],['Chromatique dur',{scale:2,speed:0,amount:1}],['Mélodie, tonalité de la session',{key:12,scale:3,speed:20,amount:1}]];
export const FORGE_PACK={name:'FORGE',label:'FORGE / DYNAMIQUE & RYTHME',color:'#d08a4e',description:'Transitoires, multibande, compression destructrice, trémolo rythmique, saturation multibande, écho granulaire, rider de niveau, basse psychoacoustique, clipper, réduction de bruit, couleur rétro, flanger, inflator, compression multibande vers le haut et vers le bas, pitch/formant, correction de justesse et détection tonalité / BPM.',modules:Object.keys(FORGE_EFFECTS),instruments:[]};
