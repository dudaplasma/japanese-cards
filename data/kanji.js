// Kanji in the order Genki I introduces them (Lessons 3-12).
// The example sentences are original and are not taken from the textbook.
// lesson | kanji | kanji meaning | word | word meaning | sentence | translation | another word
const RAW = `
3|一|one|一[ひと]つ|one (thing)|コーヒーを 一[ひと]つください。|One coffee, please.|一月[いちがつ] January
3|二|two|二[ふた]つ|two (things)|りんごを 二[ふた]つください。|Two apples, please.|二月[にがつ] February
3|三|three|三[みっ]つ|three (things)|たまごが 三[みっ]つあります。|There are three eggs.|三月[さんがつ] March
3|四|four|四[よっ]つ|four (things)|パンを 四[よっ]つください。|Four bread rolls, please.|四月[しがつ] April
3|五|five|五[いつ]つ|five (things)|みかんが 五[いつ]つあります。|There are five mandarins.|五月[ごがつ] May
3|六|six|六[むっ]つ|six (things)|トマトを 六[むっ]つください。|Six tomatoes, please.|六月[ろくがつ] June
3|七|seven|七[なな]つ|seven (things)|いすが 七[なな]つあります。|There are seven chairs.|七月[しちがつ] July
3|八|eight|八[やっ]つ|eight (things)|ケーキが 八[やっ]つあります。|There are eight cakes.|八月[はちがつ] August
3|九|nine|九[ここの]つ|nine (things)|たまごを 九[ここの]つください。|Nine eggs, please.|九月[くがつ] September
3|十|ten|十[とお]|ten (things)|みかんを 十[とお]ください。|Ten mandarins, please.|十月[じゅうがつ] October
3|百|hundred|百[ひゃく]|one hundred|このペンは 百円[ひゃくえん]です。|This pen is 100 yen.|三百[さんびゃく] three hundred
3|千|thousand|千[せん]|one thousand|このランチは 千円[せんえん]です。|This lunch is 1,000 yen.|三千[さんぜん] three thousand
3|万|ten thousand|一万[いちまん]|ten thousand|このかばんは 一万円[いちまんえん]です。|This bag is 10,000 yen.|百万[ひゃくまん] one million
3|円|yen; circle|百円[ひゃくえん]|100 yen|このノートは 百円[ひゃくえん]です。|This notebook is 100 yen.|千円[せんえん] 1,000 yen
3|時|time; hour|三時[さんじ]|three o'clock|いま 三時[さんじ]です。|It is three o'clock now.|時計[とけい] clock, watch
4|日|day; sun|日曜日[にちようび]|Sunday|日曜日[にちようび]はうちでゆっくりします。|On Sundays I relax at home.|毎日[まいにち] every day
4|本|book; origin|本[ほん]|book|この 本[ほん]はおもしろいです。|This book is interesting.|日本[にほん] Japan
4|人|person|人[ひと]|person|あの 人[ひと]はだれですか。|Who is that person?|日本人[にほんじん] Japanese person
4|月|moon; month|月[つき]|moon|月[つき]がとてもきれいです。|The moon is very beautiful.|月曜日[げつようび] Monday
4|火|fire|火曜日[かようび]|Tuesday|火曜日[かようび]にテストがあります。|There is a test on Tuesday.|火[ひ] fire
4|水|water|水[みず]|water|お 水[みず]をください。|Water, please.|水曜日[すいようび] Wednesday
4|木|tree|木[き]|tree|あそこに 大[おお]きい 木[き]があります。|There is a big tree over there.|木曜日[もくようび] Thursday
4|金|gold; money|お 金[かね]|money|お 金[かね]がありません。|I have no money.|金曜日[きんようび] Friday
4|土|soil|土曜日[どようび]|Saturday|土曜日[どようび]にサッカーをします。|I play soccer on Saturday.|お 土産[みやげ] souvenir
4|曜|day of the week|何曜日[なんようび]|what day of the week|きょうは 何曜日[なんようび]ですか。|What day is it today?|月曜日[げつようび] Monday
4|上|up; above|上[うえ]|on, above|ねこがテーブルの 上[うえ]にいます。|The cat is on the table.|上手[じょうず]な good at
4|下|down; below|下[した]|under, below|かばんはいすの 下[した]にあります。|The bag is under the chair.|地下鉄[ちかてつ] subway
4|中|middle; inside|中[なか]|inside|さいふはかばんの 中[なか]です。|The wallet is in the bag.|中国[ちゅうごく] China
4|半|half|三時半[さんじはん]|half past three|三時半[さんじはん]にバスが 来[き]ます。|The bus comes at half past three.|半分[はんぶん] half
5|山|mountain|山[やま]|mountain|あの 山[やま]は 高[たか]いです。|That mountain is high.|富士山[ふじさん] Mt. Fuji
5|川|river|川[かわ]|river|川[かわ]で 泳[およ]ぎました。|I swam in the river.|小川[おがわ] stream
5|元|origin|元気[げんき]な|healthy, energetic|わたしの 犬[いぬ]はとても 元気[げんき]です。|My dog is very energetic.|元[もと] origin, former
5|気|spirit|天気[てんき]|weather|きょうはいい 天気[てんき]ですね。|Nice weather today, isn't it?|元気[げんき]な healthy, energetic
5|天|heaven|天国[てんごく]|heaven|ここは 天国[てんごく]みたいです。|This place is like heaven.|天気[てんき] weather
5|私|I; private|私[わたし]|I, me|私[わたし]は 音楽[おんがく]が 好[す]きです。|I like music.|私立[しりつ] private (school)
5|今|now|今[いま]|now|今[いま]、 何時[なんじ]ですか。|What time is it now?|今日[きょう] today
5|田|rice field|田[た]んぼ|rice field|うちの 前[まえ]に 田[た]んぼがあります。|There is a rice field in front of my house.|山田[やまだ] Yamada (surname)
5|女|woman|女[おんな]の 人[ひと]|woman|あの 女[おんな]の 人[ひと]は 先生[せんせい]です。|That woman is a teacher.|女性[じょせい] woman, female
5|男|man|男[おとこ]の 人[ひと]|man|あの 男[おとこ]の 人[ひと]は 医者[いしゃ]です。|That man is a doctor.|男性[だんせい] man, male
5|見|see|見[み]る|to see, to watch|毎晩[まいばん]テレビを 見[み]ます。|I watch TV every night.|花見[はなみ] flower viewing
5|行|go|行[い]く|to go|明日[あした] 海[うみ]に 行[い]きます。|I will go to the sea tomorrow.|銀行[ぎんこう] bank
5|食|eat|食[た]べる|to eat|朝[あさ]、パンを 食[た]べます。|I eat bread in the morning.|食堂[しょくどう] cafeteria
5|飲|drink|飲[の]む|to drink|毎朝[まいあさ]お 茶[ちゃ]を 飲[の]みます。|I drink tea every morning.|飲[の]み 物[もの] a drink
6|東|east|東[ひがし]|east|駅[えき]の 東[ひがし]に 公園[こうえん]があります。|There is a park east of the station.|東京[とうきょう] Tokyo
6|西|west|西[にし]|west|私[わたし]の 町[まち]は 大阪[おおさか]の 西[にし]です。|My town is west of Osaka.|関西[かんさい] Kansai region
6|南|south|南[みなみ]|south|南[みなみ]の 島[しま]に 行[い]きたいです。|I want to go to a southern island.|南口[みなみぐち] south exit
6|北|north|北[きた]|north|北[きた]の 冬[ふゆ]は 寒[さむ]いです。|Winter in the north is cold.|北海道[ほっかいどう] Hokkaido
6|口|mouth|口[くち]|mouth|口[くち]を 開[あ]けてください。|Please open your mouth.|入口[いりぐち] entrance
6|出|go out|出[で]る|to leave, to go out|八時[はちじ]にうちを 出[で]ます。|I leave home at eight.|出口[でぐち] exit
6|右|right|右[みぎ]|right|右[みぎ]に 曲[ま]がってください。|Please turn right.|右手[みぎて] right hand
6|左|left|左[ひだり]|left|銀行[ぎんこう]は 左[ひだり]にあります。|The bank is on the left.|左手[ひだりて] left hand
6|分|minute; divide|五分[ごふん]|five minutes|駅[えき]まで 五分[ごふん]です。|It is five minutes to the station.|分[わ]かる to understand
6|先|ahead|先生[せんせい]|teacher|先生[せんせい]に 質問[しつもん]しました。|I asked the teacher a question.|先週[せんしゅう] last week
6|生|life; birth|学生[がくせい]|student|弟[おとうと]は 学生[がくせい]です。|My younger brother is a student.|生[う]まれる to be born
6|大|big|大[おお]きい|big|大[おお]きい 車[くるま]ですね。|That's a big car.|大人[おとな] adult
6|学|study|大学[だいがく]|university|姉[あね]は 大学[だいがく]で 働[はたら]いています。|My older sister works at a university.|学校[がっこう] school
6|外|outside|外[そと]|outside|外[そと]は 寒[さむ]いです。|It is cold outside.|海外[かいがい] overseas
6|国|country|国[くに]|country|どこの 国[くに]から 来[き]ましたか。|What country did you come from?|外国[がいこく] foreign country
7|京|capital|東京[とうきょう]|Tokyo|来月[らいげつ] 東京[とうきょう]に 行[い]きます。|I am going to Tokyo next month.|京都[きょうと] Kyoto
7|子|child|子[こ]ども|child|公園[こうえん]に 子[こ]どもがいます。|There are children in the park.|女[おんな]の 子[こ] girl
7|小|small|小[ちい]さい|small|小[ちい]さい 犬[いぬ]が 好[す]きです。|I like small dogs.|小学校[しょうがっこう] elementary school
7|会|meet|会[あ]う|to meet|駅[えき]で 友[とも]だちに 会[あ]います。|I will meet a friend at the station.|会話[かいわ] conversation
7|社|company; shrine|会社[かいしゃ]|company|母[はは]の 会社[かいしゃ]は 大阪[おおさか]にあります。|My mother's company is in Osaka.|神社[じんじゃ] shrine
7|父|father|お 父[とう]さん|father|お 父[とう]さんは 元気[げんき]ですか。|Is your father well?|父[ちち] my father
7|母|mother|お 母[かあ]さん|mother|お 母[かあ]さんに 電話[でんわ]しましたか。|Did you call your mother?|母[はは] my mother
7|高|high; expensive|高[たか]い|high, expensive|この 時計[とけい]は 高[たか]いです。|This watch is expensive.|高校[こうこう] high school
7|校|school|学校[がっこう]|school|学校[がっこう]まで 歩[ある]きます。|I walk to school.|高校生[こうこうせい] high school student
7|毎|every|毎日[まいにち]|every day|毎日[まいにち] 日本語[にほんご]を 勉強[べんきょう]します。|I study Japanese every day.|毎週[まいしゅう] every week
7|語|language; word|日本語[にほんご]|Japanese language|日本語[にほんご]は 楽[たの]しいです。|Japanese is fun.|英語[えいご] English language
7|文|sentence; writing|文化[ぶんか]|culture|日本[にほん]の 文化[ぶんか]が 好[す]きです。|I like Japanese culture.|作文[さくぶん] composition, essay
7|帰|return|帰[かえ]る|to go home|六時[ろくじ]にうちに 帰[かえ]ります。|I go home at six.|帰国[きこく]する to return to one's country
7|入|enter|入[はい]る|to enter|お 風呂[ふろ]に 入[はい]ります。|I take a bath.|入口[いりぐち] entrance
8|員|member|店員[てんいん]|shop clerk|店員[てんいん]さんに 聞[き]きましょう。|Let's ask the shop clerk.|会社員[かいしゃいん] office worker
8|新|new|新[あたら]しい|new|新[あたら]しい 靴[くつ]を 買[か]いました。|I bought new shoes.|新聞[しんぶん] newspaper
8|聞|listen; ask|聞[き]く|to listen, to ask|電車[でんしゃ]で 音楽[おんがく]を 聞[き]きます。|I listen to music on the train.|新聞[しんぶん] newspaper
8|作|make|作[つく]る|to make|カレーを 作[つく]りました。|I made curry.|作品[さくひん] a work (of art)
8|仕|serve|仕事[しごと]|work, job|仕事[しごと]は 九時[くじ]からです。|Work starts at nine.|仕方[しかた] way of doing
8|事|matter; thing|食事[しょくじ]|meal|いっしょに 食事[しょくじ]をしませんか。|Shall we have a meal together?|火事[かじ] a fire
8|電|electricity|電話[でんわ]|telephone|あとで 電話[でんわ]します。|I will call later.|電気[でんき] electricity, light
8|車|car|車[くるま]|car|車[くるま]で 行[い]きましょう。|Let's go by car.|電車[でんしゃ] train
8|休|rest|休[やす]む|to rest, to be absent|少[すこ]し 休[やす]みましょう。|Let's rest a little.|休[やす]み holiday, day off
8|言|say|言[い]う|to say|もう 一度[いちど] 言[い]ってください。|Please say it once more.|言葉[ことば] word, language
8|読|read|読[よ]む|to read|寝[ね]る 前[まえ]に 本[ほん]を 読[よ]みます。|I read a book before going to sleep.|読書[どくしょ] reading books
8|思|think|思[おも]う|to think|いい 店[みせ]だと 思[おも]います。|I think it is a good shop.|思[おも]い 出[で] memory
8|次|next|次[つぎ]|next|次[つぎ]の 駅[えき]で 降[お]ります。|I get off at the next station.|次回[じかい] next time
8|何|what|何[なに]|what|週末[しゅうまつ]、 何[なに]をしますか。|What will you do this weekend?|何時[なんじ] what time
9|午|noon|午前[ごぜん]|morning, a.m.|午前[ごぜん] 十時[じゅうじ]に 始[はじ]まります。|It starts at 10 a.m.|正午[しょうご] noon
9|後|after; behind|午後[ごご]|afternoon, p.m.|午後[ごご]は 図書館[としょかん]にいます。|I will be at the library in the afternoon.|後[うし]ろ behind
9|前|before; front|前[まえ]|front, before|駅[えき]の 前[まえ]で 待[ま]っています。|I am waiting in front of the station.|名前[なまえ] name
9|名|name|名前[なまえ]|name|ここに 名前[なまえ]を 書[か]いてください。|Please write your name here.|有名[ゆうめい]な famous
9|白|white|白[しろ]い|white|白[しろ]いシャツを 着[き]ています。|I am wearing a white shirt.|面白[おもしろ]い interesting
9|雨|rain|雨[あめ]|rain|雨[あめ]が 降[ふ]っています。|It is raining.|大雨[おおあめ] heavy rain
9|書|write|書[か]く|to write|友[とも]だちにカードを 書[か]きました。|I wrote a card to a friend.|辞書[じしょ] dictionary
9|友|friend|友[とも]だち|friend|友[とも]だちと 昼[ひる]ごはんを 食[た]べました。|I ate lunch with a friend.|親友[しんゆう] best friend
9|間|interval; between|時間[じかん]|time, hours|今日[きょう]は 時間[じかん]がありません。|I have no time today.|間[あいだ] between
9|家|house; home|家[いえ]|house, home|私[わたし]の 家[いえ]は 駅[えき]に 近[ちか]いです。|My house is near the station.|家族[かぞく] family
9|話|speak; story|話[はな]す|to speak|ゆっくり 話[はな]してください。|Please speak slowly.|電話[でんわ] telephone
9|少|few; little|少[すこ]し|a little|日本語[にほんご]が 少[すこ]し 分[わ]かります。|I understand a little Japanese.|少[すく]ない few
9|古|old|古[ふる]い|old (things)|この 寺[てら]はとても 古[ふる]いです。|This temple is very old.|中古[ちゅうこ] second-hand
9|知|know|知[し]る|to get to know|その 歌[うた]を 知[し]っています。|I know that song.|知[し]り 合[あ]い acquaintance
9|来|come|来[く]る|to come|もうすぐバスが 来[く]ると 思[おも]います。|I think the bus will come soon.|来週[らいしゅう] next week
10|住|live; reside|住[す]む|to live (somewhere)|兄[あに]は 京都[きょうと]に 住[す]んでいます。|My older brother lives in Kyoto.|住所[じゅうしょ] address
10|正|correct|正[ただ]しい|correct|正[ただ]しい 答[こた]えはどれですか。|Which is the correct answer?|お 正月[しょうがつ] New Year
10|年|year|今年[ことし]|this year|今年[ことし]の 夏[なつ]は 暑[あつ]かったです。|This summer was hot.|来年[らいねん] next year
10|売|sell|売[う]る|to sell|駅[えき]でお 弁当[べんとう]を 売[う]っています。|They sell boxed lunches at the station.|売店[ばいてん] kiosk, stand
10|買|buy|買[か]う|to buy|スーパーで 魚[さかな]を 買[か]います。|I buy fish at the supermarket.|買[か]い 物[もの] shopping
10|町|town|町[まち]|town|静[しず]かな 町[まち]に 住[す]みたいです。|I want to live in a quiet town.|町長[ちょうちょう] town mayor
10|長|long; chief|長[なが]い|long|この 川[かわ]は 長[なが]いです。|This river is long.|社長[しゃちょう] company president
10|道|road; way|道[みち]|road, way|道[みち]が 分[わ]かりません。|I don't know the way.|書道[しょどう] calligraphy
10|雪|snow|雪[ゆき]|snow|昨日[きのう] 雪[ゆき]が 降[ふ]りました。|It snowed yesterday.|新雪[しんせつ] fresh snow
10|立|stand|立[た]つ|to stand|ここに 立[た]ってください。|Please stand here.|国立[こくりつ] national
10|自|self|自分[じぶん]|oneself|自分[じぶん]で 作[つく]りました。|I made it myself.|自転車[じてんしゃ] bicycle
10|夜|night|夜[よる]|night|夜[よる]は 静[しず]かです。|It is quiet at night.|今夜[こんや] tonight
10|朝|morning|朝[あさ]|morning|朝[あさ]の 空気[くうき]が 好[す]きです。|I like the morning air.|朝食[ちょうしょく] breakfast
10|持|hold; have|持[も]つ|to hold, to carry|かばんを 持[も]ちましょうか。|Shall I carry your bag?|気持[きも]ち feeling
11|手|hand|手[て]|hand|ご 飯[はん]の 前[まえ]に 手[て]を 洗[あら]います。|I wash my hands before meals.|歌手[かしゅ] singer
11|紙|paper|手紙[てがみ]|letter|祖母[そぼ]に 手紙[てがみ]を 書[か]きました。|I wrote a letter to my grandmother.|紙[かみ] paper
11|好|like|好[す]きな|favorite, liked|好[す]きな 食[た]べ 物[もの]は 何[なん]ですか。|What food do you like?|大好[だいす]きな loved
11|近|near|近[ちか]い|near|スーパーはここから 近[ちか]いです。|The supermarket is near here.|近所[きんじょ] neighborhood
11|明|bright|明[あか]るい|bright|この 部屋[へや]は 明[あか]るいです。|This room is bright.|明日[あした] tomorrow
11|病|illness|病気[びょうき]|illness|病気[びょうき]で 仕事[しごと]を 休[やす]みました。|I took time off work because I was sick.|病人[びょうにん] sick person
11|院|institution|病院[びょういん]|hospital|この 町[まち]には 大[おお]きい 病院[びょういん]があります。|This town has a big hospital.|美容院[びよういん] hair salon
11|映|reflect; project|映画[えいが]|movie|昨日[きのう]の 映画[えいが]は 長[なが]かったです。|Yesterday's movie was long.|映画館[えいがかん] movie theater
11|画|picture|画家[がか]|painter|おじは 画家[がか]です。|My uncle is a painter.|計画[けいかく] plan
11|歌|song; sing|歌[うた]|song|この 歌[うた]は 有名[ゆうめい]です。|This song is famous.|歌[うた]う to sing
11|市|city; market|市場[いちば]|market|市場[いちば]で 野菜[やさい]を 買[か]いました。|I bought vegetables at the market.|京都市[きょうとし] Kyoto City
11|所|place|近所[きんじょ]|neighborhood|近所[きんじょ]に 新[あたら]しいカフェがあります。|There is a new cafe in the neighborhood.|台所[だいどころ] kitchen
11|勉|make effort|勉強[べんきょう]|study|勉強[べんきょう]は 毎日[まいにち] 少[すこ]しずつします。|I study a little every day.|勤勉[きんべん]な hard-working
11|強|strong|強[つよ]い|strong|今日[きょう]は 風[かぜ]が 強[つよ]いです。|The wind is strong today.|勉強[べんきょう]する to study
11|有|have; exist|有名[ゆうめい]な|famous|ここは 有名[ゆうめい]なレストランです。|This is a famous restaurant.|有料[ゆうりょう] paid, not free
11|旅|travel|旅行[りょこう]|trip, travel|夏[なつ]に 旅行[りょこう]をします。|I will take a trip in summer.|旅館[りょかん] Japanese inn
12|昔|long ago|昔[むかし]|long ago|昔[むかし]、ここに 川[かわ]がありました。|Long ago, there was a river here.|大昔[おおむかし] ancient times
12|々|repeats the kanji before it|時々[ときどき]|sometimes|時々[ときどき]ピアノを 弾[ひ]きます。|I sometimes play the piano.|人々[ひとびと] people
12|神|god|神社[じんじゃ]|shrine|お 正月[しょうがつ]に 神社[じんじゃ]に 行[い]きました。|I went to a shrine at New Year.|神様[かみさま] god
12|早|early|早[はや]い|early|まだ 早[はや]いですよ。|It is still early.|早朝[そうちょう] early morning
12|起|get up|起[お]きる|to get up|今朝[けさ] 六時[ろくじ]に 起[お]きました。|I got up at six this morning.|起[お]こす to wake someone
12|牛|cow|牛[うし]|cow|北海道[ほっかいどう]で 牛[うし]を 見[み]ました。|I saw cows in Hokkaido.|牛乳[ぎゅうにゅう] milk
12|使|use|使[つか]う|to use|この 辞書[じしょ]を 使[つか]ってください。|Please use this dictionary.|大使館[たいしかん] embassy
12|働|work|働[はたら]く|to work|父[ちち]は 病院[びょういん]で 働[はたら]いています。|My father works at a hospital.|共働[ともばたら]き two-income household
12|連|take along; link|連[つ]れて 行[い]く|to take (someone) along|犬[いぬ]を 公園[こうえん]に 連[つ]れて 行[い]きます。|I take the dog to the park.|国連[こくれん] United Nations
12|別|separate|別[べつ]の|different, another|別[べつ]の 店[みせ]に 行[い]きましょう。|Let's go to another shop.|特別[とくべつ]な special
12|度|degree; times|一度[いちど]|once|もう 一度[いちど]お 願[ねが]いします。|Once more, please.|温度[おんど] temperature
12|赤|red|赤[あか]い|red|赤[あか]い 花[はな]を 買[か]いました。|I bought red flowers.|赤[あか]ちゃん baby
12|青|blue|青[あお]い|blue|空[そら]が 青[あお]いです。|The sky is blue.|青信号[あおしんごう] green light
12|色|color|色[いろ]|color|どんな 色[いろ]が 好[す]きですか。|What color do you like?|茶色[ちゃいろ] brown
`;
export const KANJI = RAW.trim().split('\n').map((line, i) => {
  const [lesson, kanji, kanjiMeaning, word, meaning, example, translation, also] = line.split('|');
  return { id: `kj:${kanji}`, deck: 'kanji', lesson: +lesson, order: i, kanji, kanjiMeaning, word, meaning, example, translation, also };
});
