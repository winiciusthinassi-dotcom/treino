// Catálogo de exercícios: grupo muscular, imagens de execução (free-exercise-db, domínio público),
// incremento de carga padrão e substitutos ordenados do mais parecido ao menos parecido.
// kind: 'load' (carga x reps), 'bw' (peso corporal, só reps), 'time' (segundos)
// knee: exercícios em que o app pergunta dor no joelho (regra 5 do plano)

export const CATALOG = {
  // ---------- Peito ----------
  supino_incl_halter: { name: 'Supino Inclinado Halter (30°)', group: 'Peito superior', img: 'Incline_Dumbbell_Press', inc: 2,
    subs: ['supino_incl_maq', 'supino_incl_smith', 'supino_reto_halter', 'supino_reto_maq'] },
  supino_incl_maq: { name: 'Supino Inclinado Máquina', group: 'Peito superior', img: 'Leverage_Incline_Chest_Press', inc: 2.5,
    subs: ['supino_incl_smith', 'supino_incl_halter', 'supino_reto_maq'] },
  supino_incl_smith: { name: 'Supino Inclinado Smith', group: 'Peito superior', img: 'Smith_Machine_Incline_Bench_Press', inc: 2.5,
    subs: ['supino_incl_maq', 'supino_incl_halter', 'supino_reto_maq'] },
  supino_reto_maq: { name: 'Supino Reto Máquina Articulada', group: 'Peito', img: 'Leverage_Chest_Press', inc: 2.5,
    subs: ['supino_reto_halter', 'supino_incl_maq', 'crucifixo_maq'] },
  supino_reto_halter: { name: 'Supino Reto Halter', group: 'Peito', img: 'Dumbbell_Bench_Press', inc: 2,
    subs: ['supino_reto_maq', 'supino_incl_halter'] },
  crucifixo_maq: { name: 'Crucifixo Máquina (Peck Deck)', group: 'Peito', img: 'Butterfly', inc: 2.5,
    subs: ['crossover', 'crucifixo_halter'] },
  crossover: { name: 'Crossover (Cabo)', group: 'Peito', img: 'Cable_Crossover', inc: 1.25,
    subs: ['crucifixo_maq', 'crucifixo_halter'] },
  crucifixo_halter: { name: 'Crucifixo Halter', group: 'Peito', img: 'Dumbbell_Flyes', inc: 2,
    subs: ['crucifixo_maq', 'crossover'] },

  // ---------- Costas: puxadas ----------
  puxada_neutra: { name: 'Puxada Alta Neutra', group: 'Costas', img: 'V-Bar_Pulldown', inc: 2.5,
    subs: ['puxada_aberta', 'puxada_unilateral', 'remada_alta_maq'] },
  puxada_aberta: { name: 'Puxada Aberta (Frente)', group: 'Costas', img: 'Wide-Grip_Lat_Pulldown', inc: 2.5,
    subs: ['puxada_neutra', 'puxada_unilateral', 'remada_alta_maq'] },
  puxada_unilateral: { name: 'Puxada Unilateral (Polia)', group: 'Costas', img: 'One_Arm_Lat_Pulldown', inc: 1.25,
    subs: ['puxada_neutra', 'puxada_aberta'] },
  remada_alta_maq: { name: 'Puxada/Remada Alta Máquina', group: 'Costas', img: 'Leverage_High_Row', inc: 2.5,
    subs: ['puxada_neutra', 'puxada_aberta'] },

  // ---------- Costas: remadas ----------
  remada_unilateral: { name: 'Remada Unilateral (Máquina/Halter)', group: 'Costas', img: 'One-Arm_Dumbbell_Row', inc: 2.5,
    subs: ['remada_maquina', 'remada_baixa', 'remada_curvada_halter'] },
  remada_baixa: { name: 'Remada Baixa Triângulo', group: 'Costas', img: 'Seated_Cable_Rows', inc: 2.5,
    subs: ['remada_maquina', 'remada_unilateral', 'remada_curvada_halter'] },
  remada_maquina: { name: 'Remada Máquina Articulada', group: 'Costas', img: 'Leverage_Iso_Row', inc: 2.5,
    subs: ['remada_baixa', 'remada_unilateral'] },
  remada_curvada_halter: { name: 'Remada Curvada Halter', group: 'Costas', img: 'Bent_Over_Two-Dumbbell_Row', inc: 2,
    subs: ['remada_unilateral', 'remada_baixa'] },

  // ---------- Ombros ----------
  desenv_maquina: { name: 'Desenvolvimento Máquina', group: 'Ombros', img: 'Machine_Shoulder_Military_Press', inc: 2.5,
    subs: ['desenv_halter', 'desenv_smith'] },
  desenv_halter: { name: 'Desenvolvimento Halter', group: 'Ombros', img: 'Dumbbell_Shoulder_Press', inc: 2,
    subs: ['desenv_maquina', 'desenv_smith'] },
  desenv_smith: { name: 'Desenvolvimento Smith', group: 'Ombros', img: 'Smith_Machine_Overhead_Shoulder_Press', inc: 2.5,
    subs: ['desenv_maquina', 'desenv_halter'] },
  elev_lat_cabo: { name: 'Elevação Lateral (Cabo)', group: 'Ombro lateral', img: 'Cable_Seated_Lateral_Raise', inc: 1.25,
    subs: ['elev_lat_halter'] },
  elev_lat_halter: { name: 'Elevação Lateral (Halter)', group: 'Ombro lateral', img: 'Side_Lateral_Raise', inc: 1,
    subs: ['elev_lat_cabo'] },
  crucifixo_inv: { name: 'Crucifixo Invertido (Máquina)', group: 'Ombro posterior', img: 'Reverse_Machine_Flyes', inc: 2.5,
    subs: ['face_pull', 'crucifixo_inv_cabo', 'crucifixo_inv_halter'] },
  crucifixo_inv_cabo: { name: 'Crucifixo Invertido (Cabo)', group: 'Ombro posterior', img: 'Cable_Rear_Delt_Fly', inc: 1.25,
    subs: ['crucifixo_inv', 'face_pull', 'crucifixo_inv_halter'] },
  crucifixo_inv_halter: { name: 'Crucifixo Invertido (Halter)', group: 'Ombro posterior', img: 'Reverse_Flyes', inc: 1,
    subs: ['crucifixo_inv', 'face_pull'] },
  face_pull: { name: 'Face Pull', group: 'Ombro posterior', img: 'Face_Pull', inc: 1.25,
    subs: ['crucifixo_inv_cabo', 'crucifixo_inv'] },

  // ---------- Tríceps ----------
  triceps_testa: { name: 'Tríceps Testa (Polia/Halter)', group: 'Tríceps', img: 'Cable_Lying_Triceps_Extension', inc: 1.25,
    subs: ['triceps_frances', 'triceps_corda', 'triceps_barra'] },
  triceps_corda: { name: 'Tríceps Corda', group: 'Tríceps', img: 'Triceps_Pushdown_-_Rope_Attachment', inc: 1.25,
    subs: ['triceps_barra', 'triceps_testa', 'triceps_frances'] },
  triceps_barra: { name: 'Tríceps Barra (Polia)', group: 'Tríceps', img: 'Triceps_Pushdown', inc: 1.25,
    subs: ['triceps_corda', 'triceps_testa'] },
  triceps_frances: { name: 'Tríceps Francês (Corda)', group: 'Tríceps', img: 'Cable_Rope_Overhead_Triceps_Extension', inc: 1.25,
    subs: ['triceps_testa', 'triceps_corda'] },

  // ---------- Bíceps ----------
  biceps_corda: { name: 'Bíceps Corda (Polia)', group: 'Bíceps', img: 'Cable_Hammer_Curls_-_Rope_Attachment', inc: 1.25,
    subs: ['rosca_martelo', 'rosca_cabo', 'rosca_halter'] },
  rosca_scott: { name: 'Rosca Scott Máquina', group: 'Bíceps', img: 'Machine_Preacher_Curls', inc: 2.5,
    subs: ['rosca_cabo', 'rosca_halter', 'rosca_direta'] },
  rosca_direta: { name: 'Rosca Direta (Barra)', group: 'Bíceps', img: 'Barbell_Curl', inc: 2,
    subs: ['rosca_halter', 'rosca_cabo', 'rosca_scott'] },
  rosca_halter: { name: 'Rosca Alternada Halter', group: 'Bíceps', img: 'Dumbbell_Bicep_Curl', inc: 2,
    subs: ['rosca_direta', 'rosca_cabo'] },
  rosca_cabo: { name: 'Rosca no Cabo', group: 'Bíceps', img: 'Standing_Biceps_Cable_Curl', inc: 1.25,
    subs: ['rosca_direta', 'rosca_halter', 'biceps_corda'] },
  rosca_martelo: { name: 'Rosca Martelo Halter', group: 'Bíceps', img: 'Hammer_Curls', inc: 2,
    subs: ['biceps_corda', 'rosca_halter'] },
  biset_rosca_triceps: { name: 'Rosca Direta + Tríceps Corda (bi-set)', group: 'Braços', img: 'Barbell_Curl', inc: 1.25,
    subs: ['rosca_cabo', 'triceps_corda'] },

  // ---------- Quadríceps ----------
  hack: { name: 'Hack Squat Angular', group: 'Quadríceps', img: 'Hack_Squat', inc: 2.5, knee: true,
    subs: ['leg_press', 'leg_press_smith', 'bulgaro'] },
  leg_press: { name: 'Leg Press 45°', group: 'Quadríceps', img: 'Leg_Press', inc: 5, knee: true,
    subs: ['hack', 'leg_press_smith'] },
  leg_press_smith: { name: 'Leg Press no Smith/Horizontal', group: 'Quadríceps', img: 'Smith_Machine_Leg_Press', inc: 5, knee: true,
    subs: ['leg_press', 'hack'] },
  extensora: { name: 'Cadeira Extensora', group: 'Quadríceps', img: 'Leg_Extensions', inc: 2.5, knee: true,
    subs: ['leg_press'] },
  bulgaro: { name: 'Búlgaro / Afundo (Halter)', group: 'Quadríceps e glúteo', img: 'Split_Squat_with_Dumbbells', inc: 2, knee: true,
    subs: ['leg_press', 'hack'] },

  // ---------- Posterior e glúteo ----------
  flexora_cadeira: { name: 'Cadeira Flexora', group: 'Posterior de coxa', img: 'Seated_Leg_Curl', inc: 2.5,
    subs: ['mesa_flexora', 'stiff'] },
  mesa_flexora: { name: 'Mesa Flexora', group: 'Posterior de coxa', img: 'Lying_Leg_Curls', inc: 2.5,
    subs: ['flexora_cadeira', 'stiff'] },
  stiff: { name: 'Stiff (Halter)', group: 'Posterior e glúteo', img: 'Stiff-Legged_Dumbbell_Deadlift', inc: 2,
    subs: ['rdl_barra', 'mesa_flexora', 'flexora_cadeira'] },
  rdl_barra: { name: 'Levantamento Romeno (Barra)', group: 'Posterior e glúteo', img: 'Romanian_Deadlift', inc: 2.5,
    subs: ['stiff', 'mesa_flexora'] },
  hip_thrust: { name: 'Hip Thrust (Elevação Pélvica)', group: 'Glúteo', img: 'Barbell_Hip_Thrust', inc: 2.5,
    subs: ['ponte_gluteo', 'gluteo_cabo'] },
  ponte_gluteo: { name: 'Ponte de Glúteo (Barra)', group: 'Glúteo', img: 'Barbell_Glute_Bridge', inc: 2.5,
    subs: ['hip_thrust', 'gluteo_cabo'] },
  gluteo_cabo: { name: 'Glúteo no Cabo/Máquina (Coice)', group: 'Glúteo', img: 'Glute_Kickback', inc: 1.25,
    subs: ['hip_thrust', 'abdutora'] },
  abdutora: { name: 'Cadeira Abdutora', group: 'Glúteo médio', img: 'Thigh_Abductor', inc: 2.5,
    subs: ['gluteo_cabo'] },

  // novos (sem foto de execução ainda: o app mostra o ícone)
  adutora: { name: 'Cadeira Adutora', group: 'Adutores', img: 'Thigh_Adductor', inc: 2.5,
    subs: ['abdutora', 'agach_sumo'] },
  agach_sumo: { name: 'Agachamento Sumô (Halter)', group: 'Glúteo e adutores', img: 'Plie_Dumbbell_Squat', inc: 2, knee: true,
    subs: ['leg_press', 'agach_goblet', 'hip_thrust'] },
  agach_goblet: { name: 'Agachamento Goblet (até o banco)', group: 'Quadríceps e glúteo', img: 'Goblet_Squat', inc: 2, knee: true,
    subs: ['leg_press', 'leg_press_smith', 'agach_sumo'] },
  puxada_supinada: { name: 'Puxada Supinada (Pegada Fechada)', group: 'Costas', img: 'Underhand_Cable_Pulldowns', inc: 2.5,
    subs: ['puxada_neutra', 'puxada_aberta', 'puxada_unilateral'] },
  pullover_cabo: { name: 'Pulldown Braço Estendido (Corda)', group: 'Costas', img: 'Rope_Straight-Arm_Pulldown', inc: 1.25,
    subs: ['puxada_unilateral', 'puxada_neutra'] },

  // treinos próprios (Isabelle, Yasmim)
  belt_squat: { name: 'Agachamento Sumô (Belt Squat)', group: 'Glúteo e adutores', img: 'Plie_Dumbbell_Squat', inc: 2.5, knee: true,
    subs: ['agach_sumo', 'leg_press'] },
  agach_livre: { name: 'Agachamento Livre (Barra)', group: 'Quadríceps e glúteo', img: 'Barbell_Full_Squat', inc: 2.5, knee: true,
    subs: ['agach_smith', 'leg_press', 'hack'] },
  agach_smith: { name: 'Agachamento Smith', group: 'Quadríceps e glúteo', img: 'Smith_Machine_Squat', inc: 2.5, knee: true,
    subs: ['agach_livre', 'leg_press', 'hack'] },
  extensora_uni: { name: 'Cadeira Extensora Unilateral', group: 'Quadríceps', img: 'Single-Leg_Leg_Extension', inc: 2.5, knee: true,
    subs: ['extensora', 'bulgaro'] },
  stiff_barra: { name: 'Stiff com Barra', group: 'Posterior e glúteo', img: 'Stiff-Legged_Barbell_Deadlift', inc: 2.5,
    subs: ['stiff', 'rdl_barra', 'mesa_flexora'] },
  banco_romano: { name: 'Banco Romano (Lombar)', group: 'Lombar', img: 'Hyperextensions_Back_Extensions', inc: 2.5,
    subs: ['lombar_maquina', 'bird_dog'] },
  lombar_maquina: { name: 'Lombar Máquina', group: 'Lombar', img: null, inc: 2.5,
    subs: ['banco_romano', 'bird_dog'] },
  puxada_fechada: { name: 'Puxada Alta Barra Fechada', group: 'Costas', img: 'Close-Grip_Front_Lat_Pulldown', inc: 2.5,
    subs: ['puxada_supinada', 'puxada_neutra', 'puxada_aberta'] },
  remada_baixa_aberta: { name: 'Remada Baixa Aberta', group: 'Costas', img: 'Seated_Cable_Rows', inc: 2.5,
    subs: ['remada_baixa', 'remada_unilateral', 'remada_maquina'] },
  remada_curvada_barra: { name: 'Remada Curvada (Barra)', group: 'Costas', img: 'Bent_Over_Barbell_Row', inc: 2.5,
    subs: ['remada_curvada_halter', 'remada_maquina', 'remada_baixa'] },
  supino_reto_barra: { name: 'Supino Reto (Barra)', group: 'Peito', img: 'Barbell_Bench_Press_-_Medium_Grip', inc: 2.5,
    subs: ['supino_reto_halter', 'supino_reto_maq'] },
  crossover_baixo: { name: 'Crossover Polia Baixa', group: 'Peito', img: 'Low_Cable_Crossover', inc: 1.25,
    subs: ['crossover', 'crucifixo_maq', 'crucifixo_halter'] },
  elev_frontal: { name: 'Elevação Frontal (Halter)', group: 'Ombro', img: 'Front_Dumbbell_Raise', inc: 1,
    subs: ['elev_lat_halter', 'desenv_halter'] },
  biceps_maquina: { name: 'Bíceps Máquina', group: 'Bíceps', img: 'Machine_Bicep_Curl', inc: 2.5,
    subs: ['rosca_scott', 'rosca_halter', 'rosca_direta'] },
  rosca_45: { name: 'Rosca 45° com Halter', group: 'Bíceps', img: 'Incline_Dumbbell_Curl', inc: 1,
    subs: ['rosca_halter', 'rosca_martelo'] },
  abd_polia: { name: 'Abdominal na Polia', group: 'Core', img: 'Cable_Crunch', inc: 2.5,
    subs: ['abd_maquina', 'abd_infra'] },

  // ---------- Panturrilha ----------
  pant_pe: { name: 'Panturrilha em Pé', group: 'Panturrilha', img: 'Standing_Calf_Raises', inc: 2.5,
    subs: ['pant_leg_press', 'pant_sent'] },
  pant_sent: { name: 'Panturrilha Sentado', group: 'Panturrilha', img: 'Seated_Calf_Raise', inc: 2.5,
    subs: ['pant_pe', 'pant_leg_press'] },
  pant_leg_press: { name: 'Panturrilha no Leg Press', group: 'Panturrilha', img: 'Calf_Press_On_The_Leg_Press_Machine', inc: 5,
    subs: ['pant_pe', 'pant_sent'] },

  // ---------- Core ----------
  prancha: { name: 'Prancha', group: 'Core', img: 'Plank', inc: 5, kind: 'time',
    subs: ['abd_infra', 'abd_reverso'] },
  abd_infra: { name: 'Abdominal Infra', group: 'Core', img: 'Flat_Bench_Lying_Leg_Raise', inc: 1, kind: 'bw',
    subs: ['abd_reverso', 'elev_pernas', 'abd_maquina'] },
  abd_reverso: { name: 'Abdominal Reverso', group: 'Core', img: 'Reverse_Crunch', inc: 1, kind: 'bw',
    subs: ['abd_infra', 'elev_pernas'] },
  elev_pernas: { name: 'Elevação de Pernas Suspenso', group: 'Core', img: 'Hanging_Leg_Raise', inc: 1, kind: 'bw',
    subs: ['abd_infra', 'abd_reverso'] },
  prancha_lateral: { name: 'Prancha Lateral', group: 'Core', img: 'Side_Bridge', inc: 5, kind: 'time',
    subs: ['prancha', 'dead_bug'] },
  dead_bug: { name: 'Dead Bug', group: 'Core (coluna)', img: 'Dead_Bug', inc: 1, kind: 'bw',
    subs: ['bird_dog', 'prancha'] },
  bird_dog: { name: 'Bird Dog (Perdigueiro)', group: 'Core (coluna)', img: null, inc: 1, kind: 'bw',
    subs: ['dead_bug', 'prancha'] },
  abd_maquina: { name: 'Abdominal Máquina', group: 'Core', img: 'Ab_Crunch_Machine', inc: 2.5,
    subs: ['abd_infra', 'abd_reverso'] },
};

// Nomes como aparecem na planilha (normalizados) -> chave do catálogo
const ALIASES = {
  'supino inclinado halter (30 graus)': 'supino_incl_halter',
  'supino inclinado halter': 'supino_incl_halter',
  'supino inclinado maquina ou smith': 'supino_incl_maq',
  'supino inclinado maquina': 'supino_incl_maq',
  'supino reto maquina articulada': 'supino_reto_maq',
  'crucifixo maquina ou crossover': 'crucifixo_maq',
  'puxada alta neutra': 'puxada_neutra',
  'puxada aberta (frente)': 'puxada_aberta',
  'remada unilateral (maquina/halter)': 'remada_unilateral',
  'remada baixa triangulo': 'remada_baixa',
  'desenvolvimento maquina': 'desenv_maquina',
  'desenvolvimento halter': 'desenv_halter',
  'elevacao lateral (cabo/halter)': 'elev_lat_cabo',
  'elevacao lateral (cabo)': 'elev_lat_cabo',
  'elevacao lateral (halter)': 'elev_lat_halter',
  'crucifixo invertido (maquina)': 'crucifixo_inv',
  'face pull': 'face_pull',
  'triceps testa (polia/halter)': 'triceps_testa',
  'triceps testa (polia)': 'triceps_testa',
  'triceps corda': 'triceps_corda',
  'biceps corda (polia)': 'biceps_corda',
  'rosca scott maquina': 'rosca_scott',
  'rosca direta + triceps corda (em sequencia)': 'biset_rosca_triceps',
  'hack squat angular': 'hack',
  'cadeira adutora': 'adutora',
  'agachamento sumo (halter)': 'agach_sumo',
  'agachamento goblet (ate o banco)': 'agach_goblet',
  'puxada supinada (pegada fechada)': 'puxada_supinada',
  'pulldown braco estendido (corda)': 'pullover_cabo',
  'prancha lateral': 'prancha_lateral',
  'dead bug': 'dead_bug',
  'bird dog (perdigueiro)': 'bird_dog',
  'leg press 45 graus': 'leg_press',
  'cadeira extensora': 'extensora',
  'cadeira flexora': 'flexora_cadeira',
  'mesa flexora': 'mesa_flexora',
  'stiff (barra ou halter)': 'stiff',
  'stiff (halter)': 'stiff',
  'hip thrust (elevacao pelvica)': 'hip_thrust',
  'afundo ou bulgaro': 'bulgaro',
  'cadeira abdutora': 'abdutora',
  'panturrilha em pe': 'pant_pe',
  'panturrilha sentado': 'pant_sent',
  'abdominal infra ou prancha': 'abd_infra',
  'abdominal infra': 'abd_infra',
  'prancha': 'prancha',
  'agachamento sumo belt squat': 'belt_squat',
  'agachamento sumo': 'agach_sumo',
  'agachamento sumo com halter ou kettlebell': 'agach_sumo',
  'bulgaro': 'bulgaro',
  'agachamento bulgaro': 'bulgaro',
  'passada': 'bulgaro',
  'agachamento livre ou smith': 'agach_livre',
  'agachamento livre com barra': 'agach_livre',
  'agachamento smith': 'agach_smith',
  'cadeira extensora unilateral': 'extensora_uni',
  'panturrilha no leg': 'pant_leg_press',
  'elevacao pelvica maquina': 'hip_thrust',
  'elevacao pelvica banco': 'hip_thrust',
  'elevacao pelvica': 'hip_thrust',
  'banco romano com halter': 'banco_romano',
  'extensao de tronco na maquina': 'lombar_maquina',
  'stiff com barra': 'stiff_barra',
  'puxada alta barra fechada': 'puxada_fechada',
  'puxada alta na polia': 'puxada_aberta',
  'remada baixa aberta': 'remada_baixa_aberta',
  'remada unilateral no banco': 'remada_unilateral',
  'remada curvada': 'remada_curvada_barra',
  'biceps maquina': 'biceps_maquina',
  'rosca com kettlebell/halter': 'rosca_halter',
  'rosca 45 com halter': 'rosca_45',
  'abdominal maquina': 'abd_maquina',
  'abdominal na polia': 'abd_polia',
  'serratil na polia (pulldown)': 'pullover_cabo',
  'elevacao frontal (halter)': 'elev_frontal',
  'triceps frances polia': 'triceps_frances',
  'triceps testa banco': 'triceps_testa',
  'triceps testa': 'triceps_testa',
  'triceps polia corda': 'triceps_corda',
  'supino maquina': 'supino_reto_maq',
  'supino banco inclinado': 'supino_incl_halter',
  'supino reto': 'supino_reto_barra',
  'supino inclinado': 'supino_incl_halter',
  'desenvolvimento com halteres': 'desenv_halter',
  'crossover polia baixa': 'crossover_baixo',
  'crucifixo na polia': 'crossover',
  'gluteo na polia': 'gluteo_cabo',
  'panturrilha sentada': 'pant_sent',
  'rosca direta': 'rosca_direta',
  'elevacao lateral': 'elev_lat_halter',
};

export function norm(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function slug(s) {
  return norm(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

// Encontra a chave do catálogo para um nome da planilha. Se não achar, usa similaridade de palavras;
// se ainda assim não achar, devolve uma chave própria ("x_nome") sem imagem.
export function keyForName(name) {
  const n = norm(name);
  if (ALIASES[n]) return ALIASES[n];
  for (const [k, v] of Object.entries(CATALOG)) if (norm(v.name) === n) return k;
  const words = new Set(n.replace(/[()/+]/g, ' ').split(' ').filter(w => w.length > 2));
  let best = null, bestScore = 0;
  for (const [k, v] of Object.entries(CATALOG)) {
    const cw = norm(v.name).replace(/[()/+°]/g, ' ').split(' ').filter(w => w.length > 2);
    const hit = cw.filter(w => words.has(w)).length;
    const score = hit / Math.max(cw.length, words.size);
    if (score > bestScore) { bestScore = score; best = k; }
  }
  if (bestScore >= 0.6) return best;
  return 'x_' + slug(name);
}

export function exInfo(key, fallbackName) {
  return CATALOG[key] || { name: fallbackName || key.replace(/^x_/, '').replace(/_/g, ' '), group: '', img: null, inc: 2.5, subs: [] };
}

export function imgUrls(key) {
  const c = CATALOG[key];
  if (!c || !c.img) return [];
  return [`img/ex/${c.img}/0.webp`, `img/ex/${c.img}/1.webp`];
}
