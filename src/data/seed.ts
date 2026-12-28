import type { Band, Card, Topic } from '../types';

type Row = [
  word: string, ipa: string, pos: string, band: Band, topics: Topic[],
  en: string, zh: string, example: string, exampleZh: string,
  collocations: string[], synonyms: string[],
];

// 釋義、例句和翻譯都是為這個 app 自行撰寫
const ROWS: Row[] = [
  // 教育
  ['curriculum', '/kəˈrɪkjələm/', 'n.', 6, ['教育'], 'all the subjects and content taught in a school or course', '課程、全部課程內容', 'Many parents want coding to be part of the primary school curriculum.', '許多家長希望把程式設計納入小學課程。', ['national curriculum', 'design a curriculum', 'curriculum reform'], ['syllabus', 'programme of study']],
  ['literacy', '/ˈlɪtərəsi/', 'n.', 6, ['教育'], 'the ability to read and write', '識字能力、讀寫能力', 'Evening classes have raised adult literacy in rural areas.', '夜間課程提升了鄉村成人的識字能力。', ['literacy rate', 'digital literacy', 'improve literacy'], ['reading and writing skills']],
  ['compulsory', '/kəmˈpʌlsəri/', 'adj.', 6, ['教育', '社會'], 'required by a rule or law', '強制的、必修的', 'Physical education is compulsory until the age of sixteen.', '體育課在十六歲以前是必修。', ['compulsory education', 'compulsory subject', 'make something compulsory'], ['mandatory', 'obligatory']],
  ['tuition', '/tjuˈɪʃn/', 'n.', 5, ['教育', '經濟'], 'teaching, especially of small groups, or the money paid for it', '教學；學費', 'Rising tuition fees discourage some students from applying to university.', '學費上漲讓部分學生打消申請大學的念頭。', ['tuition fees', 'private tuition', 'free tuition'], ['teaching', 'instruction']],
  ['assessment', '/əˈsesmənt/', 'n.', 6, ['教育'], 'the process of judging how good, able or important something is', '評量、評估', 'Continuous assessment puts less pressure on students than one final exam.', '比起一次期末考，持續評量給學生的壓力較小。', ['continuous assessment', 'risk assessment', 'carry out an assessment'], ['evaluation', 'appraisal']],
  ['discipline', '/ˈdɪsəplɪn/', 'n.', 6, ['教育'], 'controlled behaviour, or a branch of academic study', '紀律；學科', 'Learning an instrument teaches children discipline and patience.', '學樂器能讓孩子學會自律和耐心。', ['self-discipline', 'academic discipline', 'lack of discipline'], ['self-control', 'field of study']],
  ['vocational', '/vəʊˈkeɪʃənl/', 'adj.', 7, ['教育', '經濟'], 'teaching the skills needed for a particular job', '職業的、技職的', 'Governments should fund vocational training as generously as university degrees.', '政府補助技職訓練，應該和補助大學學位一樣慷慨。', ['vocational training', 'vocational course', 'vocational qualification'], ['job-related', 'occupational']],
  ['pedagogy', '/ˈpedəɡɒdʒi/', 'n.', 8, ['教育'], 'the methods and theory of teaching', '教學法、教育學', 'Good software cannot make up for poor pedagogy.', '好的軟體無法彌補差勁的教學法。', ['modern pedagogy', 'effective pedagogy', 'pedagogy and practice'], ['teaching methods', 'instructional theory']],

  // 環境
  ['mitigate', '/ˈmɪtɪɡeɪt/', 'v.', 7, ['環境'], 'to make something harmful less serious', '減輕、緩和', 'Planting trees along rivers can mitigate the damage caused by floods.', '沿河種樹可以減輕洪水造成的損害。', ['mitigate the effects', 'mitigate risk', 'mitigate climate change'], ['alleviate', 'reduce', 'lessen']],
  ['biodiversity', '/ˌbaɪəʊdaɪˈvɜːsəti/', 'n.', 7, ['環境'], 'the variety of plants and animals in a place', '生物多樣性', 'Clearing forests for farmland threatens biodiversity.', '砍伐森林開闢農地會威脅生物多樣性。', ['loss of biodiversity', 'protect biodiversity', 'marine biodiversity'], ['variety of species', 'ecological diversity']],
  ['emission', '/iˈmɪʃn/', 'n.', 6, ['環境', '科技'], 'gas, heat or light that is sent out into the air', '排放、排放物', 'The city has cut every type of vehicle emission by running electric buses.', '這座城市改用電動公車，減少了各類車輛排放。', ['carbon emissions', 'reduce emissions', 'emission standards'], ['discharge', 'release']],
  ['sustainable', '/səˈsteɪnəbl/', 'adj.', 6, ['環境', '經濟'], 'able to continue for a long time without harming the environment', '永續的、可持續的', 'Tourists are increasingly willing to pay for sustainable travel.', '遊客愈來愈願意為永續旅遊付費。', ['sustainable development', 'sustainable energy', 'environmentally sustainable'], ['eco-friendly', 'viable']],
  ['pollution', '/pəˈluːʃn/', 'n.', 5, ['環境', '健康'], 'harmful substances in air, water or soil', '汙染', 'Air pollution is worst in winter, when more people burn coal.', '冬天燒煤的人變多，空氣汙染最嚴重。', ['air pollution', 'tackle pollution', 'noise pollution'], ['contamination']],
  ['renewable', '/rɪˈnjuːəbl/', 'adj.', 6, ['環境', '科技'], 'replaced naturally and so never used up', '可再生的', 'Wind is a renewable source of energy, but it is not always reliable.', '風力是可再生能源，但供應不一定穩定。', ['renewable energy', 'renewable sources', 'renewable resources'], ['inexhaustible']],
  ['deteriorate', '/dɪˈtɪəriəreɪt/', 'v.', 7, ['環境', '健康'], 'to become worse', '惡化、變差', 'Water quality began to deteriorate after the factory opened.', '工廠開工後，水質開始惡化。', ['deteriorate rapidly', 'deteriorate further', 'conditions deteriorate'], ['worsen', 'decline', 'degenerate']],
  ['conservation', '/ˌkɒnsəˈveɪʃn/', 'n.', 6, ['環境', '文化'], 'the protection of nature, buildings or resources', '保育、保存', 'Local people must benefit from conservation if it is to succeed.', '保育工作要成功，就必須讓當地人受惠。', ['wildlife conservation', 'energy conservation', 'conservation area'], ['preservation', 'protection']],
  ['depletion', '/dɪˈpliːʃn/', 'n.', 8, ['環境', '經濟'], 'a large reduction in the amount of something available', '耗竭、大量減少', 'Overfishing has led to the depletion of cod stocks.', '過度捕撈造成鱈魚資源大量減少。', ['resource depletion', 'ozone depletion', 'depletion of stocks'], ['exhaustion', 'reduction']],

  // 科技
  ['innovation', '/ˌɪnəˈveɪʃn/', 'n.', 6, ['科技', '經濟'], 'a new idea or method, or the use of one', '創新', 'Small companies are often a rich source of innovation.', '小公司往往是創新的重要來源。', ['technological innovation', 'encourage innovation', 'drive innovation'], ['invention', 'breakthrough']],
  ['automation', '/ˌɔːtəˈmeɪʃn/', 'n.', 6, ['科技', '經濟'], 'the use of machines to do work previously done by people', '自動化', 'Automation has replaced many repetitive jobs in factories.', '自動化取代了工廠裡許多重複性工作。', ['factory automation', 'the rise of automation', 'automation of tasks'], ['mechanisation', 'computerisation']],
  ['obsolete', '/ˈɒbsəliːt/', 'adj.', 7, ['科技'], 'no longer used because something newer exists', '過時的、淘汰的', 'Streaming services have made DVD players almost obsolete.', '串流服務讓 DVD 播放機幾乎遭到淘汰。', ['become obsolete', 'render something obsolete', 'obsolete technology'], ['outdated', 'outmoded']],
  ['surveillance', '/sɜːˈveɪləns/', 'n.', 7, ['科技', '社會'], 'the careful watching of people or places', '監視、監控', 'Residents disagree about the surveillance of public parks.', '居民對公園裝設監控意見不一。', ['surveillance camera', 'under surveillance', 'mass surveillance'], ['monitoring', 'observation']],
  ['device', '/dɪˈvaɪs/', 'n.', 5, ['科技'], 'a machine or tool made for a particular purpose', '裝置、設備', 'Turning off every device before bed can help you sleep.', '睡前關掉所有電子裝置有助於入睡。', ['mobile device', 'electronic device', 'labour-saving device'], ['gadget', 'appliance']],
  ['breakthrough', '/ˈbreɪkθruː/', 'n.', 7, ['科技', '健康'], 'an important discovery made after much effort', '突破', 'Researchers hope the vaccine will be a breakthrough in cancer treatment.', '研究人員希望這種疫苗能成為癌症治療的突破。', ['major breakthrough', 'scientific breakthrough', 'make a breakthrough'], ['advance', 'discovery']],
  ['ubiquitous', '/juːˈbɪkwɪtəs/', 'adj.', 8, ['科技', '社會'], 'seeming to be everywhere', '無所不在的', 'Smartphones are now so ubiquitous that public telephones have disappeared.', '智慧型手機如今無所不在，公共電話已經消失。', ['become ubiquitous', 'ubiquitous presence', 'ubiquitous technology'], ['omnipresent', 'pervasive']],
  ['facilitate', '/fəˈsɪlɪteɪt/', 'v.', 7, ['科技', '教育'], 'to make an action or process easier', '促進、使更容易', 'Shared documents facilitate cooperation between teams in different countries.', '共用文件讓不同國家的團隊更容易合作。', ['facilitate learning', 'facilitate communication', 'facilitate access'], ['enable', 'assist', 'ease']],

  // 健康
  ['obesity', '/əʊˈbiːsəti/', 'n.', 6, ['健康'], 'the condition of being dangerously overweight', '肥胖症', 'A tax on sugary drinks may help to reduce childhood obesity.', '對含糖飲料課稅可能有助於減少兒童肥胖。', ['childhood obesity', 'obesity rate', 'tackle obesity'], ['being overweight']],
  ['sedentary', '/ˈsedntri/', 'adj.', 7, ['健康'], 'involving a lot of sitting and little exercise', '久坐的、少活動的', 'Office workers with a sedentary lifestyle should walk during breaks.', '長時間久坐的上班族應該在休息時走動。', ['sedentary lifestyle', 'sedentary job', 'sedentary behaviour'], ['inactive', 'desk-bound']],
  ['nutrition', '/njuˈtrɪʃn/', 'n.', 5, ['健康', '教育'], 'the food you eat and how it affects your body', '營養', 'Schools should teach children the basics of nutrition.', '學校應該教孩子基本的營養知識。', ['good nutrition', 'poor nutrition', 'nutrition label'], ['nourishment', 'diet']],
  ['epidemic', '/ˌepɪˈdemɪk/', 'n.', 6, ['健康', '社會'], 'the rapid spread of a disease among many people', '流行病、（疾病的）流行', 'Quick testing stopped the epidemic from reaching the capital.', '快速篩檢讓這波流行病沒有傳到首都。', ['flu epidemic', 'epidemic spreads', 'control an epidemic'], ['outbreak']],
  ['prevention', '/prɪˈvenʃn/', 'n.', 5, ['健康', '社會'], 'the act of stopping something bad from happening', '預防', 'Money spent on prevention saves hospitals far more later.', '現在花在預防上的錢，日後能替醫院省下更多。', ['crime prevention', 'disease prevention', 'prevention is better than cure'], ['avoidance']],
  ['longevity', '/lɒnˈdʒevəti/', 'n.', 8, ['健康'], 'long life, or the length of a life', '長壽；壽命', 'Strong friendships are linked to longevity as well as happiness.', '深厚的友誼和幸福感有關，也和長壽有關。', ['increase longevity', 'human longevity', 'secret of longevity'], ['long life', 'lifespan']],
  ['alleviate', '/əˈliːvieɪt/', 'v.', 7, ['健康', '社會'], 'to make pain or a problem less severe', '緩解、減輕', 'More nurses would alleviate the pressure on emergency rooms.', '增聘護理師可以緩解急診室的壓力。', ['alleviate pain', 'alleviate poverty', 'alleviate pressure'], ['ease', 'relieve', 'mitigate']],

  // 社會
  ['urbanisation', '/ˌɜːbənaɪˈzeɪʃn/', 'n.', 7, ['社會', '環境'], 'the process by which more people come to live in cities', '都市化', 'Rapid urbanisation has left many villages with few young people.', '快速都市化讓許多村莊幾乎沒有年輕人。', ['rapid urbanisation', 'the pace of urbanisation', 'urbanisation process'], ['urban growth']],
  ['infrastructure', '/ˈɪnfrəstrʌktʃə(r)/', 'n.', 6, ['社會', '經濟'], 'basic systems such as roads, power and water', '基礎建設', 'Hosting the games forced the city to improve its transport infrastructure.', '主辦運動會迫使這座城市改善交通基礎建設。', ['transport infrastructure', 'invest in infrastructure', 'ageing infrastructure'], ['public facilities', 'basic systems']],
  ['inequality', '/ˌɪnɪˈkwɒləti/', 'n.', 6, ['社會', '經濟'], 'an unfair difference between groups of people', '不平等', 'Free school meals are one way to reduce inequality.', '免費營養午餐是減少不平等的一種方法。', ['income inequality', 'gender inequality', 'social inequality'], ['disparity', 'imbalance']],
  ['community', '/kəˈmjuːnəti/', 'n.', 5, ['社會'], 'people who live in one area or share an interest', '社區、社群', 'The library is the heart of the local community.', '圖書館是當地社區的中心。', ['local community', 'sense of community', 'community service'], ['neighbourhood', 'society']],
  ['demographic', '/ˌdeməˈɡræfɪk/', 'adj.', 8, ['社會', '經濟'], 'relating to the population and the groups within it', '人口（結構）的', 'Demographic change means fewer workers will support more pensioners.', '人口結構改變，代表要由更少的勞工扶養更多退休人口。', ['demographic change', 'demographic trend', 'demographic data'], ['population-related']],
  ['deterrent', '/dɪˈterənt/', 'n.', 7, ['社會'], 'something that makes people less likely to do something', '威懾、遏阻因素', 'Some people doubt that long prison sentences are an effective deterrent.', '有些人懷疑長期徒刑能不能有效遏阻犯罪。', ['effective deterrent', 'act as a deterrent', 'deterrent to crime'], ['disincentive', 'discouragement']],
  ['volunteer', '/ˌvɒlənˈtɪə(r)/', 'n.', 5, ['社會', '教育'], 'a person who works without being paid', '志工', 'Each volunteer spends two hours a week reading with a child.', '每位志工每週花兩小時陪一個孩子閱讀。', ['volunteer work', 'unpaid volunteer', 'recruit volunteers'], ['unpaid helper']],
  ['marginalised', '/ˈmɑːdʒɪnəlaɪzd/', 'adj.', 8, ['社會'], 'treated as unimportant and kept out of mainstream society', '被邊緣化的', 'The charity gives legal advice to marginalised groups.', '這個慈善團體為被邊緣化的群體提供法律諮詢。', ['marginalised groups', 'marginalised communities', 'feel marginalised'], ['excluded', 'disadvantaged']],

  // 經濟
  ['subsidy', '/ˈsʌbsədi/', 'n.', 7, ['經濟', '環境'], 'money paid by a government to lower the cost of something', '補助金、補貼', 'Without a subsidy, few families could afford solar panels.', '沒有補貼的話，很少家庭負擔得起太陽能板。', ['government subsidy', 'farm subsidies', 'cut subsidies'], ['grant', 'financial support']],
  ['consumption', '/kənˈsʌmpʃn/', 'n.', 6, ['經濟', '環境'], 'the act or amount of using, eating or buying something', '消耗、消費（量）', 'Meat consumption has doubled in the region since 1990.', '這個地區的肉類消費量從 1990 年以來增加一倍。', ['energy consumption', 'reduce consumption', 'fuel consumption'], ['use', 'intake']],
  ['unemployment', '/ˌʌnɪmˈplɔɪmənt/', 'n.', 5, ['經濟', '社會'], 'the state of not having a job, or the number of people without one', '失業（人數）', 'Youth unemployment rose sharply when the shipyard closed.', '造船廠關閉後，青年失業人數急遽上升。', ['unemployment rate', 'youth unemployment', 'rising unemployment'], ['joblessness']],
  ['fluctuate', '/ˈflʌktʃueɪt/', 'v.', 7, ['經濟'], 'to keep changing in level or amount', '波動', 'Oil prices fluctuate from week to week.', '油價每週都在波動。', ['fluctuate widely', 'prices fluctuate', 'fluctuate between'], ['vary', 'rise and fall']],
  ['incentive', '/ɪnˈsentɪv/', 'n.', 6, ['經濟', '社會'], 'something that encourages people to act', '誘因、獎勵', 'Cheaper tickets give commuters an incentive to leave the car at home.', '票價降低，讓通勤族有誘因不開車。', ['financial incentive', 'tax incentive', 'provide an incentive'], ['motivation', 'inducement']],
  ['affluent', '/ˈæfluənt/', 'adj.', 8, ['經濟', '社會'], 'having a lot of money and a high standard of living', '富裕的', 'Children from affluent families often have access to private tutors.', '富裕家庭的孩子往往能請私人家教。', ['affluent area', 'affluent society', 'affluent family'], ['wealthy', 'prosperous', 'well-off']],

  // 文化
  ['heritage', '/ˈherɪtɪdʒ/', 'n.', 6, ['文化', '社會'], 'traditions, buildings and customs passed down from the past', '遺產、傳統', 'Old markets are part of the heritage of the city.', '老市場是這座城市文化遺產的一部分。', ['cultural heritage', 'world heritage site', 'preserve our heritage'], ['legacy', 'tradition']],
  ['tradition', '/trəˈdɪʃn/', 'n.', 5, ['文化'], 'a custom or belief that has existed for a long time', '傳統', 'Cooking together at New Year is a family tradition.', '過年一起下廚是我們家的傳統。', ['family tradition', 'follow a tradition', 'by tradition'], ['custom', 'convention']],
  ['assimilate', '/əˈsɪməleɪt/', 'v.', 8, ['文化', '社會'], 'to become part of a group or culture', '融入、同化', 'New arrivals should not have to give up their language to assimilate.', '新移民不該為了融入社會而放棄自己的語言。', ['assimilate into society', 'assimilate culturally', 'assimilate quickly'], ['integrate', 'blend in']],
  ['authentic', '/ɔːˈθentɪk/', 'adj.', 7, ['文化'], 'real and not a copy', '真正的、道地的', 'Travellers often look for authentic food away from tourist streets.', '旅客常避開觀光街，尋找道地的食物。', ['authentic experience', 'authentic cuisine', 'authentic material'], ['genuine', 'real']],
];

export const SEED_CARDS: readonly Card[] = ROWS.map(
  ([word, ipa, pos, band, topics, en, zh, example, exampleZh, collocations, synonyms]) => ({
    id: `seed-${word}`, word, ipa, pos, band, topics, en, zh, example, exampleZh, collocations, synonyms,
  }),
);
