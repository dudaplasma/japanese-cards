// Genki introduces katakana in Lesson 2, so every katakana card carries that tag.
// katakana | romaji | hiragana | example word | reading | meaning
const CORE = `
ア|a|あ|アイス|あいす|ice cream
イ|i|い|インク|いんく|ink
ウ|u|う|ウール|うーる|wool
エ|e|え|エアコン|えあこん|air conditioner
オ|o|お|オレンジ|おれんじ|orange
カ|ka|か|カメラ|かめら|camera
キ|ki|き|キウイ|きうい|kiwi
ク|ku|く|クラス|くらす|class
ケ|ke|け|ケーキ|けーき|cake
コ|ko|こ|コーヒー|こーひー|coffee
サ|sa|さ|サラダ|さらだ|salad
シ|shi|し|シーツ|しーつ|bed sheet
ス|su|す|スープ|すーぷ|soup
セ|se|せ|セーター|せーたー|sweater
ソ|so|そ|ソース|そーす|sauce
タ|ta|た|タクシー|たくしー|taxi
チ|chi|ち|チーズ|ちーず|cheese
ツ|tsu|つ|ツアー|つあー|tour
テ|te|て|テレビ|てれび|TV
ト|to|と|トマト|とまと|tomato
ナ|na|な|ナイフ|ないふ|knife
ニ|ni|に|ニュース|にゅーす|news
ヌ|nu|ぬ|ヌードル|ぬーどる|noodles
ネ|ne|ね|ネクタイ|ねくたい|necktie
ノ|no|の|ノート|のーと|notebook
ハ|ha|は|ハム|はむ|ham
ヒ|hi|ひ|ヒーター|ひーたー|heater
フ|fu|ふ|フランス|ふらんす|France
ヘ|he|へ|ヘルメット|へるめっと|helmet
ホ|ho|ほ|ホテル|ほてる|hotel
マ|ma|ま|マスク|ますく|face mask
ミ|mi|み|ミルク|みるく|milk
ム|mu|む|ゲーム|げーむ|game
メ|me|め|メニュー|めにゅー|menu
モ|mo|も|モデル|もでる|model
ヤ|ya|や|タイヤ|たいや|tire
ユ|yu|ゆ|ユーモア|ゆーもあ|humor
ヨ|yo|よ|ヨーグルト|よーぐると|yogurt
ラ|ra|ら|ラジオ|らじお|radio
リ|ri|り|リボン|りぼん|ribbon
ル|ru|る|ルール|るーる|rule
レ|re|れ|レストラン|れすとらん|restaurant
ロ|ro|ろ|ロボット|ろぼっと|robot
ワ|wa|わ|ワイン|わいん|wine
ン|n|ん|パン|ぱん|bread
ガ|ga|が|ガソリン|がそりん|gasoline
ギ|gi|ぎ|ギター|ぎたー|guitar
グ|gu|ぐ|グラス|ぐらす|drinking glass
ゲ|ge|げ|ゲスト|げすと|guest
ゴ|go|ご|ゴルフ|ごるふ|golf
ザ|za|ざ|デザート|でざーと|dessert
ジ|ji|じ|ジーンズ|じーんず|jeans
ズ|zu|ず|ズボン|ずぼん|trousers
ゼ|ze|ぜ|ゼロ|ぜろ|zero
ゾ|zo|ぞ|ゾーン|ぞーん|zone
ダ|da|だ|ダンス|だんす|dance
デ|de|で|デパート|でぱーと|department store
ド|do|ど|ドア|どあ|door
バ|ba|ば|バス|ばす|bus
ビ|bi|び|ビール|びーる|beer
ブ|bu|ぶ|ブーツ|ぶーつ|boots
ベ|be|べ|ベッド|べっど|bed
ボ|bo|ぼ|ボール|ぼーる|ball
パ|pa|ぱ|パスタ|ぱすた|pasta
ピ|pi|ぴ|ピザ|ぴざ|pizza
プ|pu|ぷ|プール|ぷーる|swimming pool
ペ|pe|ぺ|ペン|ぺん|pen
ポ|po|ぽ|ポケット|ぽけっと|pocket
`;
// Small characters, combinations found in everyday loanwords, and rare characters.
const EXTRA = `
ー|long vowel|ー|コピー|こぴー|photocopy
ッ|small tsu (short pause)|っ|サッカー|さっかー|soccer
シャ|sha|しゃ|シャツ|しゃつ|shirt
シュ|shu|しゅ|ティッシュ|てぃっしゅ|tissue
ショ|sho|しょ|ショップ|しょっぷ|shop
チャ|cha|ちゃ|チャンス|ちゃんす|chance
チュ|chu|ちゅ|チューブ|ちゅーぶ|tube
チョ|cho|ちょ|チョコレート|ちょこれーと|chocolate
ジャ|ja|じゃ|ジャム|じゃむ|jam
ジュ|ju|じゅ|ジュース|じゅーす|juice
ジョ|jo|じょ|ジョギング|じょぎんぐ|jogging
キャ|kya|きゃ|キャンプ|きゃんぷ|camping
キュ|kyu|きゅ|バーベキュー|ばーべきゅー|barbecue
ギャ|gya|ぎゃ|ギャラリー|ぎゃらりー|gallery
ギョ|gyo|ぎょ|ギョーザ|ぎょーざ|gyoza dumplings
ニュ|nyu|にゅ|メニュー|めにゅー|menu
ヒュ|hyu|ひゅ|ヒューズ|ひゅーず|fuse
ビュ|byu|びゅ|インタビュー|いんたびゅー|interview
ピュ|pyu|ぴゅ|コンピューター|こんぴゅーたー|computer
ミュ|myu|みゅ|ミュージアム|みゅーじあむ|museum
リュ|ryu|りゅ|リュック|りゅっく|backpack
ティ|ti|てぃ|パーティー|ぱーてぃー|party
ディ|di|でぃ|キャンディー|きゃんでぃー|candy
ファ|fa|ふぁ|ソファ|そふぁ|sofa
フィ|fi|ふぃ|フィルム|ふぃるむ|film
フェ|fe|ふぇ|カフェ|かふぇ|cafe
フォ|fo|ふぉ|フォーク|ふぉーく|fork
ウィ|wi|うぃ|ハロウィン|はろうぃん|Halloween
ウェ|we|うぇ|ウェブ|うぇぶ|web
ウォ|wo|うぉ|ウォーキング|うぉーきんぐ|walking (exercise)
シェ|she|しぇ|シェフ|しぇふ|chef
ジェ|je|じぇ|ジェット|じぇっと|jet
チェ|che|ちぇ|チェック|ちぇっく|check
ヲ|o (rare)|を||||
ヂ|ji (rare)|ぢ||||
ヅ|zu (rare)|づ||||
`;
const parse = (raw, core, base) => raw.trim().split('\n').map((line, i) => {
  const [word, meaning, hiragana, example, exampleReading, translation] = line.split('|');
  return { id: `kk:${word}`, deck: 'katakana', lesson: 2, order: base + i, core, word, meaning, hiragana,
    example, exampleReading, translation, tip: TIPS[word] || '' };
});
export const TIPS = {
  シ: 'シ (shi): the short strokes lie flat and stack up the left side. The long stroke sweeps up from the bottom.',
  ツ: 'ツ (tsu): the short strokes stand up and line up along the top. The long stroke falls from the top.',
  ソ: 'ソ (so): the short stroke stands up at the top. The long stroke falls from the top.',
  ン: 'ン (n): the short stroke lies flat on the left. The long stroke sweeps up from the bottom.',
  ク: 'ク (ku): the horizontal stroke stops at the corner and turns down. Nothing sticks out on the right.',
  ケ: 'ケ (ke): the horizontal stroke runs past the vertical one and sticks out on the right.',
  ノ: 'A single falling stroke. ソ adds one short stroke at the top.',
  ア: 'ア (a): An axe: the blade on top, the handle falling away below.',
  イ: 'イ (i): A person leaning on a stick, seen from the side: a slanted back and an upright stick.',
  ウ: 'ウ (u): A roof with a chimney on top. Without the chimney and the left wall it is フ.',
  エ: 'エ (e): A steel beam seen from the end, like the ones in an elevator shaft.',
  オ: 'オ (o): An open-armed dancer kicking one leg out to the left.',
  カ: 'カ (ka): Hiragana か without the small extra stroke. The corner is sharp.',
  キ: 'キ (ki): Hiragana き without the curve at the bottom. Like the teeth of a key.',
  コ: 'コ (ko): The corner of a box, open on the left.',
  サ: 'サ (sa): A saddle rack: one long bar with two legs, the right one longer.',
  ス: 'ス (su): A coat hanger for your suit, with one leg kicking out at the bottom right.',
  セ: 'セ (se): Hiragana せ with one upright stroke missing.',
  タ: 'タ (ta): ク with one extra stroke inside. Count three strokes: ta-ta-ta.',
  チ: 'チ (chi): A cheerleader with arms out and a tilted head. The leg passes through the arms.',
  テ: 'テ (te): A telephone pole: two wires, and a pole that starts at the lower one.',
  ト: 'ト (to): A totem pole with one short branch on the right.',
  ナ: 'ナ (na): A knife crossing a line. Only two strokes.',
  ニ: 'ニ (ni): Two lines, and "ni" is also Japanese for two.',
  ヌ: 'ヌ (nu): ス with its leg crossing through, like chopsticks picking up noodles.',
  ネ: 'ネ (ne): A necktie on a hook: the small knot on top, the tie hanging down.',
  ハ: 'ハ (ha): Two halves falling apart. They never touch.',
  ヒ: 'ヒ (hi): A heater on the floor with its handle sticking out on the left.',
  フ: 'フ (fu): A flag corner blowing in the wind: one stroke, across and down.',
  ヘ: 'ヘ (he): A low hill. It looks the same in hiragana.',
  ホ: 'ホ (ho): A holy cross with a light shining on each side.',
  マ: 'マ (ma): A martini glass tipped to one side, with a drop under it.',
  ミ: 'ミ (mi): Three short lines, like three notes: mi, mi, mi.',
  ム: 'ム (mu): A cow’s muzzle: a pointed nose with a small dot of a mouth at the right.',
  メ: 'メ (me): An X that marks the spot: "meet me here". ナ is straight, メ is all slant.',
  モ: 'モ (mo): Hiragana も with flat bars. The hook runs out to the right.',
  ヤ: 'ヤ (ya): Hiragana や without the small top stroke. Like a yacht leaning in the wind.',
  ユ: 'ユ (yu): A U-boat: a hull with a flat deck that sticks out on the right.',
  ヨ: 'ヨ (yo): Three shelves for your yogurt, open on the left.',
  ラ: 'ラ (ra): フ with a flat line over it, like a raised lid.',
  リ: 'リ (ri): Two reeds by a river. The right one is longer and bends.',
  ル: 'ル (ru): Two roots: the left one bends away, the right one turns up.',
  レ: 'レ (re): One stroke down and up, like a check mark: "ready".',
  ロ: 'ロ (ro): A square, like a robot’s head.',
  ワ: 'ワ (wa): A wine glass without its stem. ウ has a chimney on top, ワ does not.',
  ヲ: 'Almost never used. You may see it in stylized writing.',
  ヂ: 'Very rare. ジ is the usual way to write "ji".',
  ヅ: 'Very rare. ズ is the usual way to write "zu".',
  ー: 'Makes the vowel before it longer. In vertical text it is written as a vertical line.',
  ッ: 'Smaller than ツ. It adds a short pause before the next consonant.',
};
export const KATAKANA = [...parse(CORE, true, 0), ...parse(EXTRA, false, 100)];
// Kana that are easy to mix up. The kana test uses these as wrong answers.
export const LOOKALIKES = ['シツ', 'ソンノ', 'クケタ', 'ウワフ', 'アマム', 'コユヨ', 'チテ', 'スヌ', 'ナメ', 'ルレ', 'セヤ', 'ロコ', 'オホ',
  'さきち', 'ぬめ', 'ねれわ', 'るろ', 'はほま', 'あお', 'いり', 'くへ', 'こに', 'たな', 'もし', 'つう', 'らち'];
