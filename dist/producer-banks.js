// Producer-style banks. Every patch is an original setting of a WarLike engine: no samples,
// loops, drum kits or presets from the producers named as models are used or reproduced.
// The names in `model` describe the musical direction only; they imply no endorsement.
// Append only: bank order and patch order fix the factory indices and the Instru bank ids.
const G='Guitares',K='Claviers & orgues',B='Basses',P='Mallets & cordes pincées',W='Cordes & vents',L='Leads & arpèges',T='Nappes & textures',D='Batteries & percussions',V='Chœurs';
// [engine, name, category, description, values]
const banks=[
 {code:'NOIR',name:'Noir Atlanta',model:'Metro Boomin',style:'Trap sombre et cinématique : cloches mineures, nappes inquiétantes, cordes d’orchestre et 808 tenue.',patches:[
  ['bass','Long Night 808',B,'808 ronde à longue tenue pour les notes qui portent toute la mesure.',{body:.82,harmonics:.12,release:.78,analog:.1}],
  ['wlabyss','Glide Sub',B,'Sub à courte chute de hauteur, saturation légère.',{drop:5,time:.06,drive:.22,attack:.004,release:.9,output:-10}],
  ['wlmatrix','Haunted Bell',P,'Cloche FM inharmonique et longue, pour les motifs mineurs.',{ratioA:3.5,ratioB:7,indexA:2.2,indexB:.9,decay:.9,attack:.002,release:.8,output:-13}],
  ['pad','Eclipse Pad',T,'Nappe lente et sombre, entrée progressive.',{attack:.9,release:3.2,width:9,analog:.35}],
  ['hardistrings','Villain Strings',W,'Cordes graves et pleines, attaque marquée.',{attack:.18,release:1.9,tone:3400,body:.78,motion:.18,output:-12}],
  ['wlchoir','Cathedral Dread',V,'Chœur en « o », large et lointain.',{vowel:.78,spread:11,width:.88,attack:.5,release:1.8,output:-13}],
  ['piano','Midnight Piano',K,'Piano feutré et assombri pour les accords espacés.',{brightness:5200,tone:-3,attack:.004,release:1.6,dynamics:.6,width:.7,output:-3}],
  ['lead','Siren Whistle',L,'Lead filtré et instable, proche d’un sifflement.',{cutoff:2400,detune:4.5,release:.42,analog:.3}],
  ['drums','Noir Kit',D,'Kick appuyé, longue queue et hi-hats présents.',{punch:.92,decay:.5,hat:.82,kit:0,humanize:.08}]]},
 {code:'GANG',name:'Gang 808',model:'808 Mafia',style:'Trap agressive : 808 saturée, cuivres de guerre, cordes d’horreur et leads tranchants.',patches:[
  ['bass','Clip 808',B,'808 pleine et saturée, riche en harmoniques.',{body:.95,harmonics:.34,release:.6,analog:.22}],
  ['wlabyss','Distorted Thump',B,'Coup de sub très saturé avec chute d’une octave.',{drop:12,time:.05,drive:.82,attack:.002,release:.55,output:-13}],
  ['hardibrass','War Horns',W,'Cuivres frontaux à attaque rapide.',{attack:.035,release:.5,tone:5200,body:.9,motion:.12,output:-12}],
  ['wlimperial','Horror Staccato',W,'Cordes staccato sèches pour les ostinatos.',{strings:.95,brass:.3,width:.6,attack:.008,release:.14,output:-12}],
  ['wlvirtual','Razor Saw Lead',L,'Lead en dents de scie, résonant et court.',{detune:18,cutoff:6200,resonance:2.4,attack:.004,release:.22,pulse:.15,width:.55,output:-13}],
  ['wlmatrix','Asylum Bell',P,'Cloche FM dissonante, déclin moyen.',{ratioA:5.5,ratioB:2.5,indexA:3.1,indexB:1.4,decay:.55,attack:.002,release:.45,output:-13}],
  ['pluck','Trap Stab',P,'Pincement court et brillant pour les réponses.',{decay:.14,brightness:8200,body:.32,analog:.15}],
  ['wlchoir','Riot Choir',V,'Chœur en « a », désaccordé et direct.',{vowel:.12,spread:22,width:.7,attack:.08,release:.6,output:-12}],
  ['drums','Gang Kit',D,'Impact maximal et hi-hats au premier plan.',{punch:1,decay:.44,hat:.95,kit:0,humanize:.04}]]},
 {code:'SIDE',name:'South Side',model:'Southside',style:'808 massive, piano menaçant dans le grave et synthés sombres.',patches:[
  ['bass','Brick 808',B,'808 au corps maximal, presque pure, très longue.',{body:1,harmonics:.2,release:.88,analog:.05}],
  ['wlabyss','Chest Punch Sub',B,'Attaque percutante, chute rapide, tenue moyenne.',{drop:9,time:.03,drive:.4,attack:.002,release:.7,output:-10}],
  ['upright','Menace Piano',K,'Piano droit une octave plus bas, sourd et dynamique.',{brightness:3800,tone:-4.5,attack:.002,release:.9,dynamics:.9,width:.45,transpose:-12,output:-2}],
  ['lead','Grim Saw',L,'Lead sombre, épais et désaccordé.',{cutoff:1800,detune:14,release:.3,analog:.45}],
  ['wlspectral','Black Fog',T,'Texture spectrale grave à évolution lente.',{fm:.62,harmonics:.22,motion:.3,cutoff:1800,attack:.6,release:3.4,width:.85,output:-13}],
  ['hardireed','Snake Charmer',W,'Anche nasale et mobile pour les mélodies orientales.',{attack:.03,release:.3,tone:3600,body:.7,motion:.4,output:-12}],
  ['wlimperial','Low Strings Threat',W,'Ensemble de cordes resserré, peu de cuivres.',{strings:.88,brass:.18,width:.5,attack:.12,release:.9,output:-11}],
  ['hardicelesta','Cold Music Box',P,'Boîte à musique fine et très brillante.',{attack:.004,release:1.9,tone:9800,body:.35,motion:.1,output:-13}],
  ['drums','Side Kit',D,'Kick lourd et long, hi-hats modérés.',{punch:.98,decay:.56,hat:.7,kit:0,humanize:.05}]]},
 {code:'PARIS',name:'Mélodie AP',model:'CashMoneyAP',style:'Trap mélodique : guitares, piano doux, plucks lumineux et 808 propre.',patches:[
  ['wlnylon','Sad Nylon Loop',G,'Guitare nylon ronde pour les boucles mélancoliques.',{brightness:5200,body:.66,pickPosition:.38,damping:.2,attack:.004,decay:1.8,release:.5,drive:0,width:.7,output:-12}],
  ['wlclean','Chorus Clean Melody',G,'Électrique claire, très large, longue résonance.',{brightness:9200,body:.48,pickPosition:.28,damping:.16,attack:.006,decay:2.2,release:.7,drive:.04,width:.95,output:-13}],
  ['piano','Soft Felt Melody',K,'Piano doux à attaque arrondie.',{brightness:4200,tone:-2.5,attack:.012,release:1.9,dynamics:.55,width:.85,output:-2}],
  ['bass','Clean Melodic 808',B,'808 propre qui laisse la place à la mélodie.',{body:.7,harmonics:.05,release:.55,analog:0}],
  ['pluck','Glass Pluck',P,'Pincement cristallin, peu de corps.',{decay:.42,brightness:9600,body:.12,analog:.05}],
  ['hardiflute','Airy Topline',W,'Flûte soufflée pour la ligne du dessus.',{attack:.06,release:.5,tone:7800,body:.45,motion:.35,output:-12}],
  ['keys','Dream Keys',K,'Claviers FM doux, léger chorus.',{attack:.012,release:1.1,detune:9,analog:.15}],
  ['pad','Warm Bed',T,'Nappe chaude en soutien des guitares.',{attack:.7,release:2.6,width:16,analog:.2}],
  ['harp','Emotion Harp',P,'Harpe ouverte pour les arpèges descendants.',{brightness:9000,tone:-1,attack:.004,release:1.8,dynamics:.7,width:.9,output:-2}],
  ['drums','Mélodie Kit',D,'Kit net et léger sous les guitares.',{punch:.84,decay:.4,hat:.8,kit:0,humanize:.06}]]},
 {code:'RIOT',name:'Brass Riot',model:'Lex Luger',style:'Trap orchestrale : cuivres en stabs, cordes marcato et tension permanente.',patches:[
  ['hardibrass','Orchestral Hit Brass',W,'Stab de cuivres plein, très court.',{attack:.012,release:.32,tone:6800,body:1,motion:.05,output:-12}],
  ['wlimperial','Trap Orchestra',W,'Cordes et cuivres mêlés pour les accords frappés.',{strings:.6,brass:.78,width:.75,attack:.02,release:.3,output:-12}],
  ['hardistrings','Marcato Strings',W,'Cordes marcato brillantes.',{attack:.02,release:.28,tone:6400,body:.7,motion:.08,output:-12}],
  ['trumpet','Stab Trumpet',W,'Trompette sèche et dynamique.',{brightness:12000,tone:2,attack:.001,release:.12,dynamics:.95,width:.5,output:-3}],
  ['bass','Paint 808',B,'808 dure et tenue moyenne pour les roulements.',{body:.9,harmonics:.28,release:.42,analog:.12}],
  ['wlvirtual','Hoover Rise',L,'Unisson large et résonant, entrée glissée.',{detune:26,cutoff:4200,resonance:3.2,attack:.08,release:.4,pulse:.6,width:.8,output:-14}],
  ['wlmatrix','Tubular Doom',P,'Cloche tubulaire grave et longue.',{ratioA:1.5,ratioB:4.5,indexA:2.6,indexB:2.1,decay:1.4,attack:.002,release:1.1,output:-13}],
  ['cello','Low Staccato Cellos',W,'Violoncelles une octave plus bas, coups courts.',{brightness:7000,tone:-1.5,attack:.001,release:.14,dynamics:.9,width:.8,transpose:-12,output:-2}],
  ['drums','Riot Kit',D,'Kick dur, déclin court, hi-hats à fond.',{punch:.96,decay:.36,hat:1,kit:0,humanize:0}]]},
 {code:'CHURCH',name:'Church Trap',model:'Zaytoven',style:'Orgue d’église, piano gospel, flûte et claviers bondissants.',patches:[
  ['wltonewheel','Sunday Trap Organ',K,'Orgue à tirettes percussif pour les riffs.',{sub:.4,fundamental:.9,third:.3,octave:.55,high:.12,percussion:.5,attack:.004,release:.12,output:-12}],
  ['piano','Trap Gospel Piano',K,'Piano brillant et net pour les traits rapides.',{brightness:13500,tone:1.5,attack:.001,release:.7,dynamics:.85,width:.8,output:-2}],
  ['hardisoul','Choir Loft Organ',K,'Orgue soul plein, vibrato marqué.',{attack:.008,release:.22,tone:6400,body:.88,motion:.45,output:-12}],
  ['flute','Bird Flute',W,'Flûte une octave plus haut, articulation vive.',{brightness:14000,tone:1.25,attack:.008,release:.14,dynamics:.7,width:.4,transpose:12,output:-3}],
  ['keys','Bouncy Tines',K,'Lames FM courtes pour le jeu rebondi.',{attack:.006,release:.32,detune:3.5,analog:.1}],
  ['bass','Bando 808',B,'808 moyenne, ronde et mobile.',{body:.66,harmonics:.1,release:.34,analog:.08}],
  ['wlmatrix','Toy Bell Run',P,'Clochette FM aiguë pour les montées rapides.',{ratioA:4,ratioB:8,indexA:1.2,indexB:.5,decay:.28,attack:.002,release:.25,output:-12}],
  ['hardistrings','Soap Opera Strings',W,'Cordes claires et légères, assez courtes.',{attack:.09,release:.8,tone:7400,body:.5,motion:.3,output:-13}],
  ['drums','Church Kit',D,'Kit rebondi, jeu humanisé.',{punch:.9,decay:.34,hat:.85,kit:0,humanize:.14}]]},
 {code:'BUBBLE',name:'Bubble Arcade',model:'Pi’erre Bourne',style:'Leads « bulle », plucks de jeu vidéo, claviers lo-fi et 808 souple.',patches:[
  ['lead','Bubble Lead',L,'Lead rond et court, presque sans désaccord.',{cutoff:5200,detune:2.5,release:.12,analog:.2}],
  ['pluck','Arcade Pluck',P,'Pincement très brillant et mince.',{decay:.2,brightness:11000,body:.08,analog:.1}],
  ['wlvirtual','Cartoon Square',L,'Onde carrée étroite, sèche et joueuse.',{detune:4,cutoff:7800,resonance:1.6,attack:.002,release:.16,pulse:.92,width:.4,output:-13}],
  ['keys','Lo-Fi Toy Keys',K,'Claviers désaccordés à couleur de bande.',{attack:.005,release:.45,detune:14,analog:.55}],
  ['bass','Soft Bounce 808',B,'808 douce, presque sans harmoniques.',{body:.58,harmonics:.03,release:.46,analog:.18}],
  ['wlmatrix','Pocket Chime',P,'Carillon FM clair et court.',{ratioA:2,ratioB:6,indexA:.8,indexB:.3,decay:.22,attack:.002,release:.2,output:-12}],
  ['pad','Pastel Pad',T,'Nappe large et instable, entrée rapide.',{attack:.35,release:1.8,width:22,analog:.5}],
  ['hardipulse','Jelly Arp',L,'Pluck analogique très mobile pour les arpèges.',{attack:.003,release:.18,tone:8600,body:.4,motion:.8,output:-12}],
  ['vibes','Dream Vibes',P,'Vibraphone une octave plus haut, longue résonance.',{brightness:11000,tone:.5,attack:.001,release:1.4,dynamics:.6,width:1,transpose:12,output:-3}],
  ['drums','Bubble Kit',D,'Kick souple et hi-hats doux.',{punch:.74,decay:.42,hat:.65,kit:0,humanize:.1}]]},
 {code:'WAVE',name:'Wave Guitar',model:'Wheezy',style:'Guitares fluides, flûtes aériennes et textures ondulantes.',patches:[
  ['wlsteel','Drip Acoustic',G,'Acoustique acier équilibrée pour les boucles.',{brightness:8800,body:.58,pickPosition:.34,damping:.22,attack:.005,decay:1.5,release:.4,drive:0,width:.8,output:-12}],
  ['wlclean','Slow Swell Guitar',G,'Électrique à entrée lente et très longue tenue.',{brightness:4800,body:.7,pickPosition:.45,damping:.08,attack:.09,decay:2.8,release:1.4,drive:0,width:1,output:-13}],
  ['wljazz','Warm Hollow Lick',G,'Demi-caisse chaude pour les phrases courtes.',{brightness:3000,body:.86,pickPosition:.5,damping:.3,attack:.008,decay:1.2,release:.35,drive:.1,width:.5,output:-12}],
  ['hardiflute','Wavy Flute',W,'Flûte lente au vibrato ample.',{attack:.12,release:.7,tone:5400,body:.55,motion:.65,output:-12}],
  ['bass','Smooth Roll 808',B,'808 lisse et longue.',{body:.74,harmonics:.07,release:.68,analog:.04}],
  ['wlspectral','Ocean Texture',T,'Texture harmonique très mobile et très large.',{fm:.2,harmonics:.7,motion:.75,cutoff:4200,attack:.9,release:3.8,width:1,output:-14}],
  ['wlkora','Silk Pluck',P,'Corde pincée douce et résonante.',{pluck:.22,resonance:.6,decay:1.6,attack:.004,release:.4,output:-12}],
  ['pad','Float Pad',T,'Nappe très lente pour le fond.',{attack:1.2,release:3.6,width:14,analog:.28}],
  ['drums','Wave Kit',D,'Kit feutré à déclin moyen.',{punch:.82,decay:.46,hat:.72,kit:0,humanize:.09}]]},
 {code:'ICE',name:'North Ice',model:'Murda Beatz',style:'Cloches glacées, flûtes froides et 808 dure et propre.',patches:[
  ['hardicelesta','Ice Bell',P,'Célesta très brillant et fin.',{attack:.003,release:1.2,tone:11200,body:.28,motion:.2,output:-13}],
  ['flute','Frost Flute',W,'Flûte droite et claire.',{brightness:10500,tone:.75,attack:.015,release:.22,dynamics:.65,width:.6,output:-3}],
  ['bass','Glacier 808',B,'808 ferme et nette, sans instabilité.',{body:.86,harmonics:.16,release:.5,analog:0}],
  ['wlmatrix','Crystal FM',P,'Cloche FM pure à déclin moyen.',{ratioA:2,ratioB:5,indexA:1.6,indexB:.8,decay:.6,attack:.002,release:.55,output:-12}],
  ['lead','Thin Ice Lead',L,'Lead fin et brillant.',{cutoff:7400,detune:6,release:.2,analog:.08}],
  ['wlrompler','Snow Keys',K,'Claviers superposés avec espace.',{layer:.3,wave:0,texture:2,cutoff:5600,attack:.006,release:1.4,space:.35,output:-12}],
  ['pluck','Icicle Pluck',P,'Pincement très aigu et net.',{decay:.26,brightness:11800,body:.1,analog:0}],
  ['wlchoir','Northern Ooh',V,'Chœur en « ou » très large.',{vowel:.95,spread:6,width:.95,attack:.3,release:1.5,output:-13}],
  ['drums','Ice Kit',D,'Kick ferme et hi-hats très présents.',{punch:.94,decay:.38,hat:.92,kit:0,humanize:.03}]]},
 {code:'MEMPHIS',name:'Memphis Bounce',model:'Tay Keith',style:'808 courte et percutante, piano en stabs et rebond minimal.',patches:[
  ['bass','Short Punch 808',B,'808 courte qui laisse respirer le rythme.',{body:.92,harmonics:.22,release:.2,analog:.06}],
  ['piano','Two-Note Stab Piano',K,'Piano grave en stabs secs.',{brightness:9500,tone:.5,attack:.001,release:.3,dynamics:.95,width:.5,transpose:-12,output:-2}],
  ['lead','Phonk Square',L,'Lead court et granuleux.',{cutoff:3000,detune:1.5,release:.1,analog:.4}],
  ['wlabyss','Knock Sub',B,'Sub qui claque : chute rapide, tenue courte.',{drop:14,time:.02,drive:.5,attack:.002,release:.2,output:-11}],
  ['hardibrass','Bluff City Brass',W,'Cuivres courts et sombres.',{attack:.02,release:.2,tone:4600,body:.82,motion:.1,output:-12}],
  ['wlmbira','Cowbell Tine',D,'Lame métallique très courte, façon cloche.',{metal:.98,decay:.18,buzz:.12,attack:.002,release:.05,output:-12}],
  ['pluck','Dry Bounce Pluck',P,'Pincement sec avec du corps.',{decay:.09,brightness:6200,body:.4,analog:.2}],
  ['drums','Bounce Kit',D,'Kick maximal, déclin très court.',{punch:1,decay:.24,hat:.9,kit:0,humanize:.02}],
  ['wlchoir','Tape Chant',V,'Voix étroites et désaccordées, très courtes.',{vowel:.3,spread:26,width:.35,attack:.02,release:.3,output:-13}]]},
 {code:'STADIUM',name:'Stadium Trap',model:'Mike WiLL Made-It',style:'Gros synthés, leads d’hymne et sub profond pour les refrains.',patches:[
  ['wlvirtual','Anthem Supersaw',L,'Supersaw ouverte et très large.',{detune:30,cutoff:9200,resonance:1,attack:.01,release:.7,pulse:.2,width:1,output:-14}],
  ['bass','Arena Sub',B,'Sub très long et presque pur.',{body:.88,harmonics:.1,release:.95,analog:0}],
  ['lead','Big Room Hook',L,'Lead épais pour le thème principal.',{cutoff:6400,detune:20,release:.35,analog:.12}],
  ['wlrompler','Radio Piano Layer',K,'Couches brillantes de type piano avec espace.',{layer:.6,wave:1,texture:0,cutoff:8800,attack:.004,release:1.6,space:.3,output:-12}],
  ['pad','Wide Halo',T,'Nappe au désaccord maximal utile.',{attack:.5,release:2.9,width:30,analog:.1}],
  ['hardipulse','Club Pluck',L,'Pluck plein et brillant.',{attack:.002,release:.22,tone:9800,body:.7,motion:.3,output:-12}],
  ['wlimperial','Victory Brass',W,'Cuivres d’ensemble larges.',{strings:.25,brass:.9,width:.9,attack:.04,release:.5,output:-12}],
  ['wlabyss','Drop Zone',B,'Chute de deux octaves, lente, pour les transitions.',{drop:24,time:.18,drive:.35,attack:.002,release:1.2,output:-11}],
  ['drums','Stadium Kit',D,'Kick long pour les refrains.',{punch:.97,decay:.6,hat:.78,kit:0,humanize:.05}]]},
 {code:'SPACE',name:'Crash Space',model:'TM88',style:'Arpèges spatiaux, leads très désaccordés et textures flottantes.',patches:[
  ['wlvirtual','Orbit Arp Saw',L,'Dent de scie résonante et courte pour les arpèges.',{detune:9,cutoff:5200,resonance:4.5,attack:.002,release:.14,pulse:.3,width:.9,output:-13}],
  ['wlspectral','Alien Vox Pad',T,'Nappe FM vocale et mouvante.',{fm:.78,harmonics:.4,motion:.85,cutoff:3200,attack:.4,release:2.6,width:.9,output:-13}],
  ['lead','Detuned Haze',L,'Lead sombre, très désaccordé et instable.',{cutoff:2600,detune:28,release:.5,analog:.6}],
  ['bass','Warped 808',B,'808 à hauteur légèrement flottante.',{body:.8,harmonics:.18,release:.72,analog:.45}],
  ['wldrift','Meteor Dust',T,'Nuage granulaire dense et dispersé.',{grain:.05,density:28,scatter:.7,attack:.2,release:2.2,output:-14}],
  ['wlmatrix','Laser Bell',P,'Cloche FM très aiguë et métallique.',{ratioA:7,ratioB:3,indexA:2.8,indexB:.6,decay:.4,attack:.002,release:.6,output:-13}],
  ['pad','Zero Gravity',T,'Nappe la plus lente et la plus longue de la banque.',{attack:1.6,release:4,width:26,analog:.4}],
  ['hardipulse','Sequencer Blip',L,'Note très courte au mouvement maximal.',{attack:.002,release:.09,tone:5400,body:.5,motion:.95,output:-12}],
  ['drums','Space Kit',D,'Kit ample, hi-hats brillants.',{punch:.87,decay:.48,hat:.88,kit:0,humanize:.07}]]},
 {code:'SILK',name:'Silk Trap',model:'London on da Track',style:'Claviers soyeux, cordes amples et mélodies chantantes.',patches:[
  ['epiano','Velvet Rhodes',K,'Piano électrique adouci et large.',{brightness:6800,tone:-1.5,attack:.004,release:1.3,dynamics:.6,width:1,output:-2}],
  ['hardistrings','Lush Legato',W,'Cordes lentes et longues.',{attack:.4,release:2.4,tone:5000,body:.65,motion:.35,output:-12}],
  ['piano','Champagne Piano',K,'Piano clair et ouvert.',{brightness:11000,tone:1,attack:.002,release:1.5,dynamics:.7,width:1,output:-2}],
  ['bass','Silk 808',B,'808 feutrée et régulière.',{body:.68,harmonics:.04,release:.62,analog:.02}],
  ['wlkora','Harp Run',P,'Corde pincée longue pour les glissandos.',{pluck:.3,resonance:.5,decay:2.1,attack:.002,release:.7,output:-12}],
  ['keys','Slow Jam Tines',K,'Lames FM lentes et longues.',{attack:.02,release:1.4,detune:7,analog:.2}],
  ['violin','Solo Cry Violin',W,'Violon solo à entrée douce.',{brightness:8200,tone:-.5,attack:.06,release:.5,dynamics:.75,width:.6,output:-3}],
  ['wlchoir','Soft Aah Stack',V,'Chœur en « a » doux et large.',{vowel:.25,spread:10,width:.85,attack:.28,release:1.2,output:-13}],
  ['drums','Silk Kit',D,'Kit doux et très humanisé.',{punch:.76,decay:.44,hat:.6,kit:0,humanize:.15}]]},
 {code:'EMO',name:'Emo Net',model:'Nick Mira (Internet Money)',style:'Guitares émotives, piano solitaire et plucks pour l’emo-trap.',patches:[
  ['wlsteel','Heartbreak Picking',G,'Acoustique acier jouée aux doigts.',{brightness:6400,body:.62,pickPosition:.3,damping:.28,attack:.003,decay:1.1,release:.3,drive:0,width:.6,output:-12}],
  ['wlcrunch','Pop-Punk Chug',G,'Électrique saturée et étouffée.',{brightness:7800,body:.56,pickPosition:.2,damping:.7,attack:.001,decay:.4,release:.08,drive:.8,width:.8,output:-17}],
  ['piano','Lonely Piano',K,'Piano sombre à très longue tenue.',{brightness:6000,tone:-2,attack:.006,release:2.2,dynamics:.5,width:.6,output:-2}],
  ['bass','Emo 808',B,'808 équilibrée, légèrement instable.',{body:.78,harmonics:.14,release:.58,analog:.1}],
  ['pluck','Lucid Pluck',P,'Pincement moyen à couleur analogique.',{decay:.34,brightness:7200,body:.22,analog:.25}],
  ['wlmuted','Muted Emo Riff',G,'Guitare étouffée pour les riffs en croches.',{brightness:5600,body:.5,pickPosition:.24,damping:.85,attack:.002,decay:.3,release:.07,drive:.12,width:.7,output:-13}],
  ['pad','Bedroom Haze',T,'Nappe très instable, façon cassette.',{attack:.6,release:2.2,width:19,analog:.6}],
  ['kalimba','Sad Kalimba',P,'Kalimba adoucie et résonante.',{brightness:8000,tone:-1,attack:.001,release:.9,dynamics:.65,width:.8,output:-2}],
  ['drums','Emo Kit',D,'Kick appuyé, hi-hats nets.',{punch:.93,decay:.4,hat:.86,kit:0,humanize:.05}]]},
 {code:'NOLA',name:'Bounce NOLA',model:'Mannie Fresh (ère Cash Money Records)',style:'Bounce de La Nouvelle-Orléans : cuivres synthétiques, pizzicatos, orgue et percussions accordées.',patches:[
  ['hardibrass','Second Line Brass',W,'Cuivres brillants et très courts.',{attack:.008,release:.18,tone:7600,body:.7,motion:.2,output:-12}],
  ['lead','Bling Lead',L,'Lead médium, court et un peu sale.',{cutoff:4600,detune:10,release:.14,analog:.25}],
  ['wlimperial','Pizzicato Bounce',W,'Cordes seules, attaque immédiate et relâchement minimal.',{strings:1,brass:0,width:.45,attack:.002,release:.06,output:-11}],
  ['bass','Trigger 808',B,'808 courte et chargée en harmoniques.',{body:.76,harmonics:.3,release:.26,analog:.2}],
  ['wltonewheel','Block Party Organ',K,'Orgue très percussif, tirettes hautes ouvertes.',{sub:.1,fundamental:.75,third:.55,octave:.7,high:.3,percussion:.9,attack:.002,release:.08,output:-13}],
  ['wlngoma','Tom Roll',D,'Tambour accordé pour les roulements.',{skin:.4,decay:.5,strike:.7,attack:.002,release:.2,output:-11}],
  ['wlmatrix','Cowbell FM',D,'Cloche FM sèche et métallique.',{ratioA:5.5,ratioB:8,indexA:1.8,indexB:1.1,decay:.12,attack:.002,release:.08,output:-13}],
  ['drums','NOLA Kit',D,'Kit plus souple, jeu humanisé.',{punch:.8,decay:.3,hat:.7,kit:0,humanize:.12}],
  ['keys','Bounce Clav',K,'Clavier FM sec, presque sans désaccord.',{attack:.005,release:.14,detune:1.5,analog:.3}]]},
 {code:'WEST',name:'Ratchet West',model:'DJ Mustard',style:'Côte Ouest minimale : lead simple, basse pincée, voix scandées.',patches:[
  ['lead','Ratchet Lead',L,'Lead très filtré, sans désaccord, très court.',{cutoff:1400,detune:0,release:.09,analog:0}],
  ['pluck','Club Bass Pluck',B,'Pincement grave et plein, utilisable en basse.',{decay:.12,brightness:2400,body:.55,analog:.1}],
  ['bass','West Sub Hit',B,'Sub court et propre.',{body:.84,harmonics:.06,release:.24,analog:0}],
  ['wlvirtual','Hyphy Chord Stab',L,'Accord frappé, court et médium.',{detune:7,cutoff:3600,resonance:1.8,attack:.002,release:.1,pulse:.5,width:.6,output:-12}],
  ['wlchoir','Crowd Chant',V,'Voix groupées très courtes pour les contretemps.',{vowel:.45,spread:30,width:.4,attack:.004,release:.1,output:-12}],
  ['hardimallet','Minimal Mallet',P,'Mallet boisé, court et sec.',{attack:.002,release:.3,tone:5200,body:.45,motion:.1,output:-12}],
  ['epiano','Night Drive Keys',K,'Piano électrique clair pour les accords R&B.',{brightness:9000,tone:.75,attack:.002,release:.6,dynamics:.75,width:.9,output:-2}],
  ['drums','West Kit',D,'Kit sec, hi-hats en retrait.',{punch:.88,decay:.2,hat:.55,kit:0,humanize:0}]]},
 {code:'SLIDE',name:'Slide Drill',model:'808Melo · AXL Beats',style:'Drill UK et New York : 808 glissée, piano froid, voix gothiques et cordes tendues.',patches:[
  ['wlabyss','Sliding 808',B,'Longue chute de hauteur pour les glissés.',{drop:17,time:.14,drive:.45,attack:.002,release:.4,output:-11}],
  ['bass','Drill Glide Body',B,'808 dense, tenue moyenne.',{body:.9,harmonics:.26,release:.36,analog:.14}],
  ['piano','Cold Drill Piano',K,'Piano froid et resserré.',{brightness:7500,tone:-1.25,attack:.001,release:.8,dynamics:.85,width:.55,output:-2}],
  ['wlchoir','Gothic Vox',V,'Chœur sombre entre « o » et « a ».',{vowel:.65,spread:18,width:.75,attack:.16,release:.9,output:-13}],
  ['hardistrings','Tremolo Tension',W,'Cordes au mouvement presque maximal.',{attack:.05,release:.5,tone:4200,body:.6,motion:.9,output:-12}],
  ['wlmatrix','Detuned Drill Bell',P,'Cloche FM instable et sombre.',{ratioA:3,ratioB:7.5,indexA:2.4,indexB:1.6,decay:.7,attack:.002,release:.5,output:-13}],
  ['violin','Pizz Counter',W,'Violon très court pour les contre-chants.',{brightness:9800,tone:1.5,attack:.001,release:.09,dynamics:.9,width:.4,output:-3}],
  ['drums','Slide Kit',D,'Hi-hats à fond, kick ferme, jeu humanisé.',{punch:.86,decay:.28,hat:1,kit:0,humanize:.1}]]},
 {code:'COAST',name:'Coast G',model:'Dr. Dre',style:'G-funk : lead sifflé, piano en stabs, basse ronde, cordes et orgue.',patches:[
  ['lead','G Whistle',L,'Lead presque pur et légèrement instable.',{cutoff:3800,detune:.5,release:.26,analog:.35}],
  ['piano','Still Stab Piano',K,'Piano brillant, étroit, frappé court.',{brightness:12500,tone:2.5,attack:.001,release:.22,dynamics:1,width:.35,output:-2}],
  ['wltitan','Lowrider Bass',B,'Basse électrique ronde et amortie.',{pickup:.2,brightness:2600,damping:.5,attack:.004,release:.15,output:-10}],
  ['hardistrings','Chronic Strings',W,'Cordes moyennes à attaque rapide.',{attack:.06,release:.6,tone:6000,body:.55,motion:.15,output:-12}],
  ['wlvirtual','Funk Worm Bass',B,'Basse synthé résonante, presque mono.',{detune:2,cutoff:1600,resonance:3.6,attack:.006,release:.2,pulse:.1,width:.2,output:-12}],
  ['epiano','Sunset Wurli',K,'Piano électrique médium et mordant.',{brightness:5200,tone:1,attack:.002,release:.5,dynamics:.85,width:.7,output:-2}],
  ['wltonewheel','Boulevard Organ',K,'Orgue plein, tirettes graves.',{sub:.5,fundamental:1,third:.2,octave:.35,high:.06,percussion:.3,attack:.006,release:.18,output:-12}],
  ['wlmuted','Rhythm Chank',G,'Guitare étouffée brillante et sèche.',{brightness:9400,body:.42,pickPosition:.18,damping:.78,attack:.001,decay:.22,release:.05,drive:.06,width:.5,output:-13}],
  ['drums','Coast Kit',D,'Kick court et sec, hi-hats en retrait.',{punch:.95,decay:.32,hat:.66,kit:0,humanize:.08}]]},
 {code:'STUTTER',name:'Stutter Lab',model:'Timbaland',style:'Percussions accordées, synthés hachés et timbres orientaux.',patches:[
  ['wlngoma','Mouth Perc Tom',D,'Peau tendue, coup très court.',{skin:.7,decay:.22,strike:.6,attack:.002,release:.08,output:-12}],
  ['hardipulse','Stutter Synth',L,'Pluck plein et très court pour les répétitions.',{attack:.002,release:.07,tone:6800,body:.85,motion:.6,output:-12}],
  ['wlkora','Eastern Pluck',P,'Corde pincée près du chevalet, courte.',{pluck:.5,resonance:.28,decay:.7,attack:.002,release:.15,output:-12}],
  ['hardireed','Bazaar Reed',W,'Anche claire et mobile.',{attack:.02,release:.25,tone:5600,body:.6,motion:.55,output:-12}],
  ['bass','Rubber Sub',B,'Basse courte, élastique et très harmonique.',{body:.5,harmonics:.38,release:.18,analog:.3}],
  ['wlvirtual','Virginia Stab',L,'Stab d’unisson à onde carrée, très court.',{detune:14,cutoff:5000,resonance:2.2,attack:.002,release:.08,pulse:.7,width:.7,output:-13}],
  ['marimba','Jungle Marimba',P,'Marimba clair et dynamique.',{brightness:10000,tone:1,attack:.001,release:.25,dynamics:.9,width:.7,output:-2}],
  ['strum','Twang Strum',P,'Corde pincée brillante et nasale.',{brightness:13000,tone:3,attack:.001,release:.35,dynamics:.8,width:.6,output:-3}],
  ['drums','Stutter Kit',D,'Coups très courts, jeu décalé.',{punch:.9,decay:.18,hat:.74,kit:0,humanize:.16}]]},
 {code:'SPARSE',name:'Sparse Funk',model:'The Neptunes',style:'Funk dépouillé : clavinet sec, synthés en quatre temps et guitare étouffée.',patches:[
  ['keys','Dry Clav',K,'Clavier FM très sec, sans désaccord.',{attack:.005,release:.09,detune:0,analog:.12}],
  ['lead','Four-Count Synth',L,'Lead sombre et très court pour les intros.',{cutoff:2200,detune:3,release:.07,analog:.5}],
  ['wlvirtual','Space Chord',T,'Accord à onde carrée, entrée douce.',{detune:6,cutoff:2800,resonance:1.4,attack:.03,release:.9,pulse:.8,width:.65,output:-13}],
  ['wlmuted','Skate Guitar',G,'Guitare étouffée très claire et étroite.',{brightness:11000,body:.38,pickPosition:.16,damping:.6,attack:.001,decay:.35,release:.06,drive:.02,width:.3,output:-12}],
  ['bass','Thump Mono',B,'Basse très courte et ronde.',{body:.62,harmonics:.2,release:.12,analog:.25}],
  ['wlmbira','Wood Tick',D,'Lame boisée ultra-courte, façon percussion.',{metal:.08,decay:.14,buzz:0,attack:.002,release:.04,output:-11}],
  ['epiano','Bridge Rhodes',K,'Piano électrique neutre pour les ponts.',{brightness:7800,tone:0,attack:.006,release:1.1,dynamics:.65,width:1,output:-2}],
  ['wlchoir','Falsetto Pad',V,'Voix serrées et peu désaccordées.',{vowel:.55,spread:5,width:.6,attack:.1,release:.7,output:-13}],
  ['drums','Sparse Kit',D,'Kit sec et minimal.',{punch:.85,decay:.16,hat:.5,kit:0,humanize:.04}]]}
];
// Mix chains: one per role and bank, in signal-flow order, plus a master chain. Real WarLike inserts only,
// each used at most once per chain. Bass chains stay dry (no delay, no reverb).
// Enumerated controls — reverb type 1 hall, 2 chamber, 3 plate, 4 spring; compressor character 1 FET, 2 optical, 3 VCA, 4 vari-mu;
// saturation circuit 1 tube, 2 tape, 3 transformer; EQ circuit 1 console, 2 inductor, 3 passive.
// master: [VECTOR EQ gains, CIRCUIT BUS settings, VECTOR LIMIT drive, VECTOR LIMIT release]
const chains={
 NOIR:{bass:[['forgelow',{frequency:70,harmonics:-8,character:.3}],['forgeclip',{drive:4,ceiling:-1.5,shape:.35,output:-3.5}],['circuiteq',{low:1.5,lowFreq:60,body:-2,bodyFreq:300}]],
  melody:[['tilteq',{tilt:-2,pivot:1200}],['relay',{beats:.75,feedback:.38,tone:4200,mix:.2}],['aura',{type:1,mix:.24,preDelay:25,decay:3.2,tone:6500}]],
  space:[['sculpt',{highpass:160,cutoff:7500}],['orbit',{rate:.25,depth:.4,mix:.25}],['exospace',{type:1,predelay:35,decay:4.2,damping:4800,width:1,mix:.3,output:3}]],
  drums:[['forgepunch',{attack:4,sustain:-3}],['glue',{character:1,threshold:-20,ratio:3.5,attack:28,release:140,makeup:2,mix:.6}],['circuiteq',{low:1,presence:1.5,air:1,output:-2.5}]],
  master:[{g1:-.5,g5:.75},{character:3,threshold:-15,ratio:2,attack:30,release:150,mix:.75},1.25,120]},
 GANG:{bass:[['forgeclip',{drive:9,ceiling:-1,shape:.6,output:-6.5}],['ember',{drive:9,character:.55,tone:4200,mix:.45,output:-3}],['sculpt',{highpass:28,cutoff:9000}]],
  melody:[['circuitcolor',{circuit:1,drive:6,tone:9000,mix:.4,output:0}],['circuiteq',{body:-1.5,presence:2.5,presenceFreq:3200,output:2}],['slap',{time:110,feedback:.15,tone:5200,mix:.16,lowcut:180}]],
  space:[['sculpt',{highpass:220,cutoff:11000}],['vectorcomp',{threshold:-22,ratio:3,attack:12,release:120,mix:.8,output:1}],['aura',{type:2,mix:.18,preDelay:15,decay:2.2,tone:8000}]],
  drums:[['forgepunch',{attack:7,sustain:-5,output:-1}],['forgeclip',{drive:5,ceiling:-.8,shape:.5,output:0}],['circuitbus',{character:3,threshold:-18,ratio:4,attack:20,release:110,mix:.7}]],
  master:[{g1:-.75,g4:.5},{character:3,threshold:-16,ratio:2.4,attack:25,release:130,mix:.8},2,60]},
 SIDE:{bass:[['forgelow',{frequency:55,harmonics:-4,character:.5,output:-1}],['glue',{character:2,threshold:-16,ratio:4,attack:35,release:200,makeup:1.5,mix:1}],['prism',{low:2,lowFreq:55,mid:-2.5,midFreq:350,q:1.2}]],
  melody:[['tilteq',{tilt:-3,pivot:900}],['harditape',{circuit:2,drive:5,tone:7000,mix:.45,bump:1.2}],['echo',{mix:.14,feedback:.3,division:.5,tone:3500}]],
  space:[['sculpt',{highpass:140,cutoff:5200,resonance:.8}],['exospace',{type:1,predelay:20,decay:3.4,damping:3600,width:.9,mix:.26}],['hardistage',{width:1.25}]],
  drums:[['forgepunch',{attack:5,sustain:-2}],['prism',{low:2.5,lowFreq:65,high:1.5,highFreq:9000}],['glue',{character:1,threshold:-22,ratio:4,attack:30,release:120,makeup:.5,mix:.5}]],
  master:[{g0:.5,g1:-.75,g5:.5},{character:3,threshold:-15,ratio:2.2,attack:32,release:160,mix:.75},1.5,110]},
 PARIS:{bass:[['circuiteq',{low:1,lowFreq:65,body:-1.5,bodyFreq:280,presence:.5}],['vectorcomp',{threshold:-18,ratio:2.5,attack:30,release:180,mix:.85}],['color',{drive:.15,mix:.6,tone:9000}]],
  melody:[['circuiteq',{circuit:3,body:-1,bodyFreq:400,presence:1.5,air:2.5,airFreq:11000,output:4}],['alterdouble',{delay:16,depth:1.6,rate:.2,width:1,mix:.22}],['exospace',{type:3,predelay:30,decay:2.4,damping:7600,width:.95,mix:.22}]],
  space:[['sculpt',{highpass:180,cutoff:12000}],['orbit',{rate:.3,depth:.3,width:1,mix:.2}],['aura',{type:1,mix:.26,preDelay:30,decay:2.8,tone:9500}]],
  drums:[['forgepunch',{attack:3,sustain:-1.5}],['circuiteq',{presence:1,air:2}],['vectorcomp',{threshold:-19,ratio:2.2,attack:25,release:150,mix:.65}]],
  master:[{g1:-.5,g5:1},{character:4,threshold:-14,ratio:1.8,attack:34,release:180,mix:.7},1,150]},
 RIOT:{bass:[['forgeclip',{drive:7,ceiling:-1.2,shape:.45,output:-3.5}],['circuiteq',{low:2,lowFreq:70,body:-2.5,bodyFreq:320}],['vectorcomp',{threshold:-17,ratio:3.5,attack:22,release:140,mix:1}]],
  melody:[['circuiteq',{presence:2,presenceFreq:2800,air:1.5}],['vectorcomp',{threshold:-20,ratio:3,attack:10,release:100,mix:.85,output:1}],['slap',{time:85,feedback:.1,tone:6500,mix:.12,lowcut:200}]],
  space:[['prism',{low:-3,lowFreq:180,mid:1.5,midFreq:2400,high:2,highFreq:8500}],['circuitbus',{threshold:-20,ratio:3,attack:15,release:130,mix:.8}],['exospace',{type:1,predelay:12,decay:1.9,damping:7000,width:.85,mix:.2}]],
  drums:[['forgepunch',{attack:8,sustain:-6,output:-1.5}],['glue',{character:1,threshold:-24,ratio:5,attack:20,release:90,makeup:3,mix:.55}],['tilteq',{tilt:1.5,pivot:1500}]],
  master:[{g1:-.5,g4:.75,g5:.5},{character:3,threshold:-17,ratio:2.5,attack:22,release:120,mix:.8},2,70]},
 CHURCH:{bass:[['circuiteq',{low:1,lowFreq:80,body:-1,bodyFreq:260}],['glue',{character:2,threshold:-18,ratio:3,attack:25,release:160,makeup:1,mix:1}],['color',{drive:.22,mix:.5,tone:7500}]],
  melody:[['circuiteq',{body:.5,presence:2,presenceFreq:3500,air:1}],['phase',{rate:.6,frequency:800,depth:.25,mix:.18}],['aura',{type:2,mix:.16,preDelay:10,decay:1.4,tone:9000}]],
  space:[['sculpt',{highpass:200,cutoff:10000}],['alterdouble',{delay:20,depth:2.2,rate:.3,width:.9,mix:.25}],['exospace',{type:1,predelay:18,decay:2.6,damping:6200,width:.9,mix:.24,output:2.5}]],
  drums:[['forgepunch',{attack:4.5,sustain:-2.5}],['circuitbus',{character:3,threshold:-19,ratio:3,attack:28,release:140,mix:.65}],['prism',{high:2,highFreq:10000}]],
  master:[{g1:-.25,g5:.75},{character:4,threshold:-14,ratio:1.8,attack:36,release:170,mix:.7},1.25,130]},
 BUBBLE:{bass:[['color',{drive:.3,mix:.7,output:-1,tone:6000}],['sculpt',{highpass:26,cutoff:5200}],['vectorcomp',{threshold:-17,ratio:2.2,attack:35,release:200,mix:.8}]],
  melody:[['forgelofi',{noise:.08,wobble:.45,distort:.12,bits:12,tone:8200,mix:.55,output:4.5}],['orbit',{rate:.45,depth:.45,width:1,mix:.3}],['relay',{beats:.5,feedback:.3,tone:5000,mix:.18}]],
  space:[['forgelofi',{noise:.05,wobble:.6,distort:.08,bits:14,tone:6400,mix:.6}],['sculpt',{highpass:170,cutoff:6800}],['aura',{type:4,mix:.22,preDelay:20,decay:2.4,tone:5500}]],
  drums:[['harditape',{circuit:2,drive:6,tone:8000,mix:.5,bump:.8,output:-1.5}],['forgepunch',{attack:2,sustain:-1}],['tilteq',{tilt:-1,pivot:2000}]],
  master:[{g1:-.25,g3:.25,g5:-.25},{character:4,threshold:-13,ratio:1.6,attack:40,release:200,mix:.65},.75,180]},
 WAVE:{bass:[['circuiteq',{low:1.5,lowFreq:60,body:-1,bodyFreq:240}],['forgelow',{frequency:65,harmonics:-10,character:.2}],['vectorcomp',{character:2,threshold:-16,ratio:2,attack:40,release:220,mix:.8}]],
  melody:[['circuiteq',{circuit:2,body:-1.5,bodyFreq:350,presence:1,air:2,airFreq:12000}],['orbit',{rate:.2,depth:.35,width:1,mix:.28}],['alterecho',{beats:.75,feedback:.32,tone:5600,duck:.7,mix:.2}]],
  space:[['sculpt',{highpass:190,cutoff:9000}],['hardistage',{width:1.35}],['exospace',{type:1,predelay:40,decay:3.6,damping:6000,width:1,mix:.32}]],
  drums:[['forgepunch',{attack:3,sustain:-1}],['vectorcomp',{threshold:-18,ratio:2,attack:30,release:160,mix:.6}],['circuiteq',{air:1.5,airFreq:12000}]],
  master:[{g1:-.5,g2:-.25,g5:.75},{character:4,threshold:-13,ratio:1.7,attack:38,release:200,mix:.7},1,170]},
 ICE:{bass:[['forgeclip',{drive:5,ceiling:-1,shape:.3,output:-2.5}],['prism',{low:1.5,lowFreq:60,mid:-3,midFreq:400,q:1}],['vectorcomp',{threshold:-18,ratio:3,attack:25,release:150,mix:1}]],
  melody:[['tilteq',{tilt:2,pivot:1500,output:5}],['relay',{beats:.375,feedback:.34,tone:8000,mix:.18}],['exospace',{type:3,predelay:28,decay:2.8,damping:9500,width:1,mix:.24}]],
  space:[['sculpt',{highpass:230,cutoff:14000}],['alterdouble',{delay:14,depth:1.2,rate:.15,width:1,mix:.2}],['aura',{type:1,mix:.28,preDelay:35,decay:3.4,tone:11000}]],
  drums:[['forgepunch',{attack:6,sustain:-4}],['circuiteq',{low:.5,presence:2,air:2.5}],['circuitbus',{character:3,threshold:-20,ratio:3.5,attack:24,release:120,mix:.6}]],
  master:[{g1:-.5,g5:1.25},{character:3,threshold:-15,ratio:2,attack:30,release:140,mix:.75},1.5,90]},
 MEMPHIS:{bass:[['forgeclip',{drive:8,ceiling:-1,shape:.55,output:-7.5}],['forgepunch',{attack:5,sustain:-6}],['prism',{low:2.5,lowFreq:75,mid:-2,midFreq:300}]],
  melody:[['circuiteq',{body:1,bodyFreq:500,presence:1.5}],['circuitcolor',{circuit:3,drive:4,tone:8000,mix:.3,output:-1.5}],['slap',{time:70,feedback:.05,tone:4500,mix:.1,lowcut:250}]],
  space:[['sculpt',{highpass:240,cutoff:8000}],['vectorcomp',{threshold:-21,ratio:3.5,attack:8,release:90,mix:.85}],['aura',{type:2,mix:.1,preDelay:5,decay:.9,tone:6000}]],
  drums:[['forgepunch',{attack:9,sustain:-8,output:-2}],['forgeclip',{drive:6,ceiling:-.6,shape:.4,output:-3}],['tilteq',{tilt:1,pivot:1000}]],
  master:[{g1:-.75,g3:.25,g4:.5},{character:3,threshold:-17,ratio:2.6,attack:20,release:110,mix:.8},2,50]},
 STADIUM:{bass:[['forgelow',{frequency:50,harmonics:-6,character:.4}],['glue',{character:2,threshold:-17,ratio:3,attack:40,release:250,makeup:1,mix:1}],['circuiteq',{circuit:2,low:2,lowFreq:50,body:-1.5,bodyFreq:300}]],
  melody:[['forgeott',{depth:.3,time:.35,highGain:1}],['hardistage',{width:1.3}],['alterecho',{beats:.5,feedback:.28,tone:7000,duck:.6,mix:.18}]],
  space:[['forgeott',{depth:.2,time:.5,lowGain:-2,output:3}],['orbit',{rate:.15,depth:.5,width:1,mix:.3}],['exospace',{type:1,predelay:45,decay:4.8,damping:8000,width:1,mix:.34,output:3}]],
  drums:[['forgepunch',{attack:6,sustain:-3}],['circuitbus',{character:3,threshold:-18,ratio:3,attack:30,release:150,mix:.7,output:.5}],['prism',{low:2,lowFreq:60,high:2,highFreq:11000}]],
  master:[{g0:.5,g1:-.5,g5:1},{character:3,threshold:-16,ratio:2.2,attack:28,release:150,mix:.8},1.75,80]},
 SPACE:{bass:[['ember',{drive:6,character:.3,tone:3500,mix:.35,output:-2}],['sculpt',{highpass:24,cutoff:7000}],['vectorcomp',{threshold:-17,ratio:2.8,attack:30,release:190,mix:.9}]],
  melody:[['circuiteq',{presence:1,air:1.5,airFreq:9500,output:3.5}],['phase',{rate:.2,frequency:900,depth:.5,mix:.3,resonance:1.2,output:5}],['relay',{beats:.375,feedback:.48,tone:5200,mix:.26}],['aura',{type:3,mix:.22,preDelay:40,decay:3.8,tone:7500}]],
  space:[['alterfilter',{cutoff:2400,q:1.8,beats:4,depth:1400,mix:.45}],['hardistage',{width:1.4}],['exospace',{type:1,predelay:50,decay:5.4,damping:5400,width:1,mix:.38,output:2.5}]],
  drums:[['forgepunch',{attack:4,sustain:-2}],['glue',{character:1,threshold:-21,ratio:3,attack:25,release:130,makeup:2,mix:.55}],['tilteq',{tilt:.5,pivot:1750}]],
  master:[{g1:-.5,g2:-.5,g5:.5},{character:3,threshold:-15,ratio:2,attack:32,release:170,mix:.75},1.25,140]},
 SILK:{bass:[['circuiteq',{low:1,lowFreq:70,body:-.5,bodyFreq:250}],['harditape',{circuit:2,drive:3,tone:6500,mix:.4,bump:1.5}],['vectorcomp',{character:2,threshold:-16,ratio:2,attack:45,release:240,mix:.75}]],
  melody:[['harditape',{circuit:2,drive:2.5,tone:11000,mix:.35,bump:.5}],['circuiteq',{circuit:3,body:.5,presence:.5,air:2,airFreq:12500,output:2.5}],['exospace',{type:3,predelay:32,decay:2.9,damping:7000,width:1,mix:.26}]],
  space:[['sculpt',{highpass:150,cutoff:13000}],['orbit',{rate:.1,depth:.28,width:1,mix:.18}],['aura',{type:1,mix:.3,preDelay:45,decay:3.6,tone:8500}]],
  drums:[['forgepunch',{attack:2.5,sustain:0}],['vectorcomp',{threshold:-17,ratio:1.8,attack:35,release:200,mix:.6}],['prism',{low:1,lowFreq:80,high:1.5,highFreq:12000}]],
  master:[{g1:-.25,g2:.25,g5:.75},{character:4,threshold:-13,ratio:1.6,attack:40,release:230,mix:.65},.75,200]},
 EMO:{bass:[['forgeclip',{drive:6,ceiling:-1.2,shape:.4,output:-5}],['circuiteq',{low:1.5,lowFreq:65,body:-2,bodyFreq:350}],['color',{drive:.18,mix:.5,tone:8000}]],
  melody:[['forgelofi',{noise:.04,wobble:.3,distort:.1,bits:14,tone:9000,mix:.4}],['circuiteq',{body:-2,bodyFreq:300,presence:1.5,air:1.5}],['aura',{type:3,mix:.28,preDelay:20,decay:2.9,tone:7000}]],
  space:[['sculpt',{highpass:210,cutoff:7600}],['forgelofi',{noise:.1,crackle:.1,wobble:.5,distort:.05,bits:16,tone:7000,mix:.5}],['exospace',{type:1,predelay:25,decay:3.2,damping:5000,width:1,mix:.3,output:2.5}]],
  drums:[['forgepunch',{attack:5,sustain:-3}],['glue',{character:1,threshold:-20,ratio:3,attack:26,release:150,makeup:0,mix:.6}],['circuiteq',{presence:1.5,air:1.5,output:-2}]],
  master:[{g1:-.5,g4:.25,g5:.5},{character:3,threshold:-15,ratio:2,attack:30,release:160,mix:.75},1.5,95]},
 NOLA:{bass:[['prism',{low:3,lowFreq:90,mid:1,midFreq:700,q:1}],['circuitcolor',{circuit:3,drive:5,tone:6000,mix:.35,output:-1.5}],['glue',{character:3,threshold:-18,ratio:3.5,attack:18,release:120,makeup:1.5,mix:1}]],
  melody:[['circuiteq',{circuit:1,body:1.5,bodyFreq:700,presence:2,presenceFreq:2500}],['harditape',{circuit:2,drive:4.5,tone:9000,mix:.5,bump:.6,output:-1.5}],['slap',{time:120,feedback:.18,tone:5000,mix:.14,lowcut:220}]],
  space:[['prism',{low:-2,lowFreq:200,mid:2,midFreq:1800,high:1,highFreq:7000}],['vectorcomp',{threshold:-20,ratio:3,attack:14,release:110,mix:.8}],['aura',{type:2,mix:.14,preDelay:8,decay:1.2,tone:7000}]],
  drums:[['forgepunch',{attack:6.5,sustain:-4,output:1}],['harditape',{circuit:2,drive:7,tone:10000,mix:.6,bump:1,output:1}],['circuitbus',{character:3,threshold:-20,ratio:4,attack:18,release:100,mix:.7,output:2.5}]],
  master:[{g1:.25,g3:.5,g5:.25},{character:3,threshold:-16,ratio:2.4,attack:24,release:120,mix:.8},1.5,75]},
 WEST:{bass:[['vectorcomp',{threshold:-19,ratio:4,attack:15,release:100,mix:1}],['prism',{low:2,lowFreq:70,mid:-1.5,midFreq:250}],['forgeclip',{drive:3,ceiling:-1,shape:.2,output:-1.5}]],
  melody:[['sculpt',{highpass:120,cutoff:9500}],['vectorcomp',{threshold:-18,ratio:2.5,attack:12,release:90,mix:.8}],['slap',{time:95,feedback:.08,tone:7000,mix:.08,lowcut:300}]],
  space:[['sculpt',{highpass:260,cutoff:10500}],['hardistage',{width:1.15}],['aura',{type:2,mix:.12,preDelay:12,decay:1.1,tone:10000}]],
  drums:[['forgepunch',{attack:7,sustain:-7}],['circuiteq',{low:1.5,lowFreq:60,presence:2.5,presenceFreq:4000}],['circuitbus',{character:3,threshold:-17,ratio:3,attack:22,release:100,mix:.6}]],
  master:[{g1:-.75,g5:.75},{character:3,threshold:-16,ratio:2.2,attack:26,release:120,mix:.8},1.75,65]},
 SLIDE:{bass:[['ember',{drive:11,character:.7,tone:3000,mix:.5,output:-4}],['forgeclip',{drive:6,ceiling:-1,shape:.5,output:-3}],['prism',{low:1.5,lowFreq:55,mid:2,midFreq:900,q:1.4}]],
  melody:[['tilteq',{tilt:-1.5,pivot:1400}],['vectorcomp',{threshold:-19,ratio:2.6,attack:16,release:120,mix:.8}],['exospace',{type:2,predelay:15,decay:2.2,damping:4200,width:.8,mix:.2}]],
  space:[['sculpt',{highpass:200,cutoff:6200,resonance:.7}],['circuitbus',{threshold:-21,ratio:2.6,attack:26,release:145,mix:.75}],['aura',{type:1,mix:.24,preDelay:22,decay:3,tone:5000}]],
  drums:[['forgepunch',{attack:7.5,sustain:-5}],['circuiteq',{body:-1.5,presence:1.5,air:3,airFreq:9000}],['glue',{character:1,threshold:-22,ratio:4,attack:22,release:100,makeup:.5,mix:.6}]],
  master:[{g1:-.5,g4:.5},{character:3,threshold:-16,ratio:2,attack:28,release:135,mix:.75},1.25,85]},
 COAST:{bass:[['circuiteq',{low:2,lowFreq:80,body:.5,bodyFreq:200,presence:1,presenceFreq:1200}],['circuitbus',{character:3,threshold:-18,ratio:4,attack:30,release:160,mix:1}],['harditape',{circuit:2,drive:2,tone:5000,mix:.3,bump:2}]],
  melody:[['circuiteq',{circuit:1,body:-1,bodyFreq:450,presence:2,presenceFreq:4500,air:1}],['vectorcomp',{threshold:-18,ratio:2.4,attack:20,release:140,mix:.8}],['orbit',{rate:.5,depth:.2,width:.8,mix:.15}]],
  space:[['sculpt',{highpass:170,cutoff:11500}],['harditape',{circuit:2,drive:3.5,tone:9500,mix:.4,bump:.3}],['exospace',{type:3,predelay:22,decay:2,damping:6800,width:.9,mix:.18}]],
  drums:[['forgepunch',{attack:5.5,sustain:-2}],['circuiteq',{circuit:1,low:2,lowFreq:70,body:-2,bodyFreq:400,presence:2,air:1.5}],['circuitbus',{character:3,threshold:-16,ratio:4,attack:30,release:100,mix:.75,output:.5}]],
  master:[{g0:.25,g1:-.5,g4:.75},{character:4,threshold:-15,ratio:2,attack:30,release:150,mix:.8},1.5,105]},
 STUTTER:{bass:[['prism',{low:2,lowFreq:85,mid:1.5,midFreq:600,q:1.6}],['vectorcomp',{threshold:-20,ratio:4.5,attack:10,release:80,mix:1}],['color',{drive:.25,mix:.55,tone:6500}]],
  melody:[['alterfilter',{cutoff:3200,q:2.2,beats:.5,depth:1800,mix:.35}],['circuitcolor',{circuit:1,drive:3.5,tone:10000,mix:.3}],['alterecho',{beats:.25,feedback:.2,tone:6000,duck:.5,mix:.14}]],
  space:[['sculpt',{highpass:250,cutoff:9200}],['sway',{rate:4,depth:.35,pan:.7,mix:.6}],['aura',{type:2,mix:.15,preDelay:18,decay:1.6,tone:8200}]],
  drums:[['forgepunch',{attack:8.5,sustain:-9,output:-1}],['circuiteq',{body:-2.5,bodyFreq:350,presence:3,presenceFreq:3800}],['glue',{character:1,threshold:-23,ratio:6,attack:12,release:70,makeup:3,mix:.5}]],
  master:[{g1:-.5,g3:.5,g5:.5},{character:3,threshold:-16,ratio:2.3,attack:24,release:110,mix:.8},1.5,55]},
 SPARSE:{bass:[['prism',{low:1,lowFreq:100,mid:2.5,midFreq:800,q:1.2}],['circuitcolor',{circuit:3,drive:7,tone:5000,mix:.45,output:-2.5}],['sculpt',{highpass:35,cutoff:6000}]],
  melody:[['circuiteq',{body:1,bodyFreq:600,presence:2.5,presenceFreq:2200}],['color',{drive:.28,mix:.6,tone:10000}],['slap',{time:60,feedback:0,tone:6000,mix:.06,lowcut:300}]],
  space:[['sculpt',{highpass:280,cutoff:8500}],['alterdouble',{delay:12,depth:.8,rate:.1,width:.7,mix:.15}],['aura',{type:2,mix:.08,preDelay:0,decay:.7,tone:9000}]],
  drums:[['forgepunch',{attack:9.5,sustain:-10,output:-1.5}],['circuitcolor',{circuit:1,drive:8,tone:12000,mix:.4,output:-1}],['tilteq',{tilt:2,pivot:1250}]],
  master:[{g1:-.25,g3:.75,g4:.25},{character:3,threshold:-17,ratio:2.5,attack:22,release:100,mix:.8},1.25,115]}
};
// Roles: which chain a sound takes (from its Instru category), its labels, and the template category the racks understand.
export const PRODUCER_ROLES=Object.freeze({
 bass:Object.freeze({label:'808 & basses',preset:'808',category:'Basse',summary:'Chaîne sèche pour la 808 et les basses : harmoniques, écrêtage ou compression, égalisation du grave.'}),
 melody:Object.freeze({label:'Mélodies',preset:'Melody',category:'Instruments',summary:'Leads, cloches, plucks, claviers et guitares : couleur, mouvement et espace.'}),
 space:Object.freeze({label:'Nappes & cordes',preset:'Atmosphere',category:'Instruments',summary:'Nappes, chœurs, cordes et vents : coupe-bas, largeur et réverbération.'}),
 drums:Object.freeze({label:'Batterie',preset:'Drums',category:'Batterie',summary:'Kit et percussions : transitoires, cohésion et brillance.'})
});
const roleByCategory={[B]:'bass',[D]:'drums',[T]:'space',[V]:'space',[W]:'space',[G]:'melody',[K]:'melody',[P]:'melody',[L]:'melody'};
export const producerRole=category=>roleByCategory[category]||'melody';
const stagesOf=list=>Object.freeze(list.map(([id,values])=>Object.freeze({id,values:Object.freeze({...values})})));
const masterStages=([eq,bus,drive,release])=>stagesOf([['vectoreq',eq],['circuitbus',bus],['vectorlimit',{ceiling:-1,drive,release}]]);
const freeze=values=>Object.freeze({...values});
export const PRODUCER_BANKS=Object.freeze(banks.map(({patches,...bank})=>Object.freeze({...bank,folder:'Producteurs · '+bank.name,
 patches:Object.freeze(patches.map(([type,name,category,description,values])=>Object.freeze({type,name,category,description,values:freeze(values),factoryName:bank.code+' / '+name,role:producerRole(category)}))),
 mix:Object.freeze(Object.fromEntries(Object.keys(PRODUCER_ROLES).map(role=>[role,stagesOf(chains[bank.code][role])]))),
 master:masterStages(chains[bank.code].master)})));
// Preset-browser folders: the prefix of a factory name selects the bank folder.
export const PRODUCER_FOLDERS=new Map(PRODUCER_BANKS.map(bank=>[bank.code,bank.folder]));
// Factory patches by engine, in bank order. Values are copied so the catalogue stays immutable.
export function producerFactoryPresets(){
 const out={};
 for(const bank of PRODUCER_BANKS)for(const patch of bank.patches)(out[patch.type]??=[]).push({name:patch.factoryName,values:{...patch.values}});
 return out;
}
export const findProducerBank=code=>PRODUCER_BANKS.find(bank=>bank.code===code)||null;

// Mix and master templates, in the shape mix-master-templates.js validates and applies.
export const PRODUCER_GENRE='Producteurs';
const about=bank=>bank.name+' — dans l’esprit de '+bank.model+'. ';
export const producerMixId=(code,role)=>'producer-'+code.toLowerCase()+'-'+role;
export const producerMasterId=code=>'producer-'+code.toLowerCase()+'-master';
export const PRODUCER_MIX_TEMPLATES=Object.freeze(PRODUCER_BANKS.flatMap(bank=>Object.entries(PRODUCER_ROLES).map(([role,info])=>Object.freeze({
 id:producerMixId(bank.code,role),name:bank.code+' / '+info.label.toUpperCase(),genre:PRODUCER_GENRE,category:info.category,
 description:about(bank)+info.summary,bank:bank.code,role,stages:bank.mix[role]}))));
export const PRODUCER_MASTER_TEMPLATES=Object.freeze(PRODUCER_BANKS.map(bank=>Object.freeze({
 id:producerMasterId(bank.code),name:bank.code+' / MASTER',genre:PRODUCER_GENRE,category:'Master',
 description:about(bank)+'Égalisation légère, compression de bus et limiteur prudent (plafond −1 dB).',bank:bank.code,stages:bank.master})));
// Every stage also becomes a factory preset of its own plug-in, filed in the bank's folder.
export function producerEffectPresets(){
 const out={};
 for(const bank of PRODUCER_BANKS){
  for(const [role,info] of Object.entries(PRODUCER_ROLES))for(const stage of bank.mix[role])(out[stage.id]??=[]).push({name:bank.code+' / '+info.preset,values:{...stage.values}});
  for(const stage of bank.master)(out[stage.id]??=[]).push({name:bank.code+' / Master',values:{...stage.values}});
 }
 return out;
}
