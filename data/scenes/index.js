// 場面の一覧。tools/lib/scene_index.mjs が作る（手で書き換えない）。読む画面：src/dochu.html・src/3d/travel.js
window.SCENE_INDEX = [
 {
  "key": "kanbara-shuku",
  "kind": "宿場",
  "title": "蒲原宿",
  "lead": "東海道15番目の宿。御殿山のすそと駿河の海にはさまれた、海と山の宿。東の端に山が迫り、西の端で道がかぎの手に折れる。元禄の大波のあと浜から山ぎわへ移り、山すそに寺と社、南には浜へ下る道が何本も通る。広重の「夜之雪」の宿",
  "km": [
   -67.9,
   -65.89
  ],
  "gates": [
   -67.33,
   -66.19
  ],
  "start": "machi",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "higashi",
    "label": "東の木戸"
   },
   {
    "key": "suwa",
    "label": "諏訪神社"
   },
   {
    "key": "honjin",
    "label": "平岡本陣"
   },
   {
    "key": "machi",
    "label": "宿の通り"
   },
   {
    "key": "toiya",
    "label": "問屋場と山居沢川"
   },
   {
    "key": "kosatsu",
    "label": "高札場"
   },
   {
    "key": "yasaka",
    "label": "八坂神社の石段"
   },
   {
    "key": "ore",
    "label": "西の折れ"
   },
   {
    "key": "nishi",
    "label": "西の木戸"
   },
   {
    "key": "waka",
    "label": "和歌宮神社"
   },
   {
    "key": "hama",
    "label": "吹上の浜"
   },
   {
    "key": "shio",
    "label": "塩浜と塩焼き小屋"
   },
   {
    "key": "ichirizuka",
    "label": "一里塚"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "小金村",
    "ll": [
     138.595653,
     35.116748
    ],
    "out": [
     138.595547,
     35.116725
    ],
    "km": -67.86
   },
   "edo": {
    "side": "edo",
    "label": "七難坂の手前の松並木",
    "ll": [
     138.613171,
     35.123868
    ],
    "out": [
     138.613261,
     35.12392
    ],
    "km": -65.92
   }
  },
  "mb": 2
 },
 {
  "key": "fujikawa",
  "kind": "道中",
  "title": "富士川の渡しと岩淵",
  "lead": "道中の場面 ― 間の宿 岩淵の小休本陣と栗の粉餅の茶屋の前を過ぎ、坂を下って富士川の岸へ。日本三大急流のひとつを、流されながら斜めに渡る渡し舟。広い川原を歩いて、もう一筋を渡り、松の茂る水神の森へ。川上に富士",
  "km": [
   -62.95,
   -60.78
  ],
  "gates": null,
  "start": "watashi",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "watashi",
    "label": "富士川の渡し"
   },
   {
    "key": "fuji",
    "label": "川原の富士"
   },
   {
    "key": "suijin",
    "label": "水神の森"
   },
   {
    "key": "yashiro",
    "label": "水神社"
   },
   {
    "key": "saka",
    "label": "岩淵の坂"
   },
   {
    "key": "machi",
    "label": "岩淵の家並み"
   },
   {
    "key": "honjin",
    "label": "小休本陣 常盤家"
   },
   {
    "key": "masugata",
    "label": "かぎの手の折れ"
   },
   {
    "key": "shinpoin",
    "label": "新豊院"
   },
   {
    "key": "ichirizuka",
    "label": "岩淵の一里塚"
   },
   {
    "key": "kashi",
    "label": "岩淵河岸の高瀬舟"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "中之郷村",
    "ll": [
     138.617361,
     35.147436
    ],
    "out": [
     138.617297,
     35.147363
    ],
    "km": -62.94
   },
   "edo": {
    "side": "edo",
    "label": "松岡村",
    "ll": [
     138.631149,
     35.155707
    ],
    "out": [
     138.631259,
     35.155707
    ],
    "km": -60.78
   }
  },
  "mb": 1.5
 },
 {
  "key": "yoshiwara-shuku",
  "kind": "宿場",
  "title": "吉原宿と左富士",
  "lead": "東海道14番目の宿。高潮で2度 場所を移り、田の中を北へ大きく曲がる道の先にできた、本陣2軒の大きな宿。曲がり道の松並木では、東海道でもめずらしく、京へ上る人の左に富士が見える「左富士」。江戸へ下る行列では、振り返ると松の間に見える",
  "km": [
   -56.02,
   -52.97
  ],
  "gates": [
   -55.82,
   -54.41
  ],
  "start": "machi",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "hidari",
    "label": "左富士"
   },
   {
    "key": "wada",
    "label": "和田川の土橋"
   },
   {
    "key": "higashi",
    "label": "東の木戸"
   },
   {
    "key": "honjin",
    "label": "長谷川本陣"
   },
   {
    "key": "kami",
    "label": "神尾本陣"
   },
   {
    "key": "toiya",
    "label": "問屋場と高札場"
   },
   {
    "key": "machi",
    "label": "宿の通り"
   },
   {
    "key": "ore",
    "label": "かぎの手の折れ"
   },
   {
    "key": "tenjin",
    "label": "天神社"
   },
   {
    "key": "yotoku",
    "label": "陽徳寺"
   },
   {
    "key": "nishi",
    "label": "西の木戸と小潤井川"
   },
   {
    "key": "akuoji",
    "label": "悪王子社"
   },
   {
    "key": "ichirizuka",
    "label": "依田橋の一里塚"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "依田原新田の松並木",
    "ll": [
     138.678104,
     35.160646
    ],
    "out": [
     138.678037,
     35.160574
    ],
    "km": -55.98
   },
   "edo": {
    "side": "edo",
    "label": "依田橋の松並木",
    "ll": [
     138.698346,
     35.150511
    ],
    "out": [
     138.698416,
     35.150441
    ],
    "km": -53
   }
  },
  "mb": 2
 },
 {
  "key": "ukishima",
  "kind": "道中",
  "title": "浮島ヶ原と柏原",
  "lead": "道中の場面 ― 沼田新田の一里塚から柏原の立場へ。街道は砂の高まりの上をまっすぐ東へ。北は葦の茂る浮島沼と田で、その向こうにさえぎるもののない富士と愛鷹山。南は松の砂丘をはさんで駿河の海",
  "km": [
   -49.25,
   -47.2
  ],
  "gates": null,
  "start": "bogaku",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "fuji",
    "label": "浮島沼と富士"
   },
   {
    "key": "matsu",
    "label": "松並木の富士"
   },
   {
    "key": "ichirizuka",
    "label": "一里塚"
   },
   {
    "key": "mura",
    "label": "柏原の家並み"
   },
   {
    "key": "tera",
    "label": "立円寺"
   },
   {
    "key": "bogaku",
    "label": "望嶽碑と富士"
   },
   {
    "key": "yashiro",
    "label": "六王子神社"
   },
   {
    "key": "honjin",
    "label": "柏原本陣"
   },
   {
    "key": "chaya",
    "label": "茶屋と蒲焼"
   },
   {
    "key": "tanaka",
    "label": "田の中の社"
   },
   {
    "key": "hama",
    "label": "浜"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "沼田新田の松並木",
    "ll": [
     138.734524,
     35.137362
    ],
    "out": [
     138.734416,
     35.137376
    ],
    "km": -49.2
   },
   "edo": {
    "side": "edo",
    "label": "植田新田の松並木",
    "ll": [
     138.755613,
     35.134218
    ],
    "out": [
     138.755723,
     35.134214
    ],
    "km": -47.24
   }
  },
  "mb": 2.3
 },
 {
  "key": "hara-shuku",
  "kind": "宿場",
  "title": "原宿",
  "lead": "東海道13番目の宿。富士を真正面に見る、砂の高まりの上の細長い宿。本陣のとなりには、大名もシーボルトも訪れた花の庭「帯笑園」。白隠さんの松蔭寺、北には葦と深田の浮島ヶ原、南には松の砂丘と駿河の海",
  "km": [
   -44.95,
   -42.1
  ],
  "gates": [
   -43.75,
   -42.31
  ],
  "start": "machi",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "asafuji",
    "label": "原の富士と鶴"
   },
   {
    "key": "higashi",
    "label": "東の木戸"
   },
   {
    "key": "honjin",
    "label": "渡辺本陣"
   },
   {
    "key": "toiya",
    "label": "問屋場"
   },
   {
    "key": "kosatsu",
    "label": "高札場と浅間神社"
   },
   {
    "key": "taisho",
    "label": "帯笑園"
   },
   {
    "key": "shoin",
    "label": "松蔭寺"
   },
   {
    "key": "machi",
    "label": "宿の通り"
   },
   {
    "key": "rokken",
    "label": "六軒町"
   },
   {
    "key": "ichirizuka",
    "label": "一里塚"
   },
   {
    "key": "hama",
    "label": "浜と松原"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "原の一里塚の先",
    "ll": [
     138.780767,
     35.1301
    ],
    "out": [
     138.780662,
     35.130127
    ],
    "km": -44.9
   },
   "edo": {
    "side": "edo",
    "label": "大塚新田の松並木",
    "ll": [
     138.808964,
     35.121094
    ],
    "out": [
     138.809059,
     35.121049
    ],
    "km": -42.14
   }
  },
  "mb": 2.9
 },
 {
  "key": "numazu-shuku",
  "kind": "宿場",
  "title": "沼津宿",
  "lead": "宿場の場面 ― 出口町の見附から平町の見附まで約1.8km。水野家5万石の沼津城の足もとを、狩野川ぞいに折れ曲がって通る城下町の宿。本陣3・脇本陣1、旅籠55軒。南に千本松原",
  "km": [
   -37.95,
   -34.95
  ],
  "gates": [
   -37.16,
   -35.33
  ],
  "start": "ote",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "ote",
    "label": "大手門"
   },
   {
    "key": "kawaguruwa",
    "label": "川廓の堀"
   },
   {
    "key": "sanju",
    "label": "三重櫓"
   },
   {
    "key": "honjin",
    "label": "本陣の前"
   },
   {
    "key": "toiya",
    "label": "問屋場"
   },
   {
    "key": "yokocho",
    "label": "通横町"
   },
   {
    "key": "honcho",
    "label": "本町"
   },
   {
    "key": "fudatsuji",
    "label": "札辻の橋"
   },
   {
    "key": "kawa",
    "label": "狩野川"
   },
   {
    "key": "tasogare",
    "label": "川ぞい"
   },
   {
    "key": "matsubara",
    "label": "千本松原"
   },
   {
    "key": "fuji",
    "label": "富士を望む"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "東間門村",
    "ll": [
     138.847134,
     35.099598
    ],
    "out": [
     138.847041,
     35.099646
    ],
    "km": -37.9
   },
   "edo": {
    "side": "edo",
    "label": "日吉村の松並木",
    "ll": [
     138.87203,
     35.099492
    ],
    "out": [
     138.872136,
     35.099514
    ],
    "km": -34.98
   }
  },
  "mb": 2.7
 },
 {
  "key": "mishima-shuku",
  "kind": "宿場",
  "title": "三島宿",
  "lead": "宿場の場面 ― 上方見附から江戸方見附まで約2km。三嶋大社の門前町で、箱根の西の坂の下。本陣2・脇本陣3・問屋場1、旅籠74軒",
  "km": [
   -31.6,
   -28.98
  ],
  "gates": [
   -31.34,
   -29.31
  ],
  "start": "torii",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "torii",
    "label": "三嶋大社"
   },
   {
    "key": "ike",
    "label": "神池"
   },
   {
    "key": "romon",
    "label": "楼門"
   },
   {
    "key": "haiden",
    "label": "拝殿"
   },
   {
    "key": "shinmachi",
    "label": "新町橋"
   },
   {
    "key": "honjin",
    "label": "本陣の前"
   },
   {
    "key": "toiya",
    "label": "問屋場"
   },
   {
    "key": "genbe",
    "label": "源兵衛橋"
   },
   {
    "key": "hirokoji",
    "label": "六反田町"
   },
   {
    "key": "senganhi",
    "label": "千貫樋"
   },
   {
    "key": "fuji",
    "label": "富士を望む"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "上方見附",
    "ll": [
     138.905295,
     35.115869
    ],
    "out": [
     138.905204,
     35.115818
    ],
    "km": -31.32
   },
   "edo": {
    "side": "edo",
    "label": "河原ヶ谷村の東の端",
    "ll": [
     138.928891,
     35.122522
    ],
    "out": [
     138.928994,
     35.122556
    ],
    "km": -29.02
   }
  },
  "mb": 3
 },
 {
  "key": "nishikida",
  "kind": "道中",
  "title": "錦田の松並木",
  "lead": "三島宿を出て山田川の橋を渡り、愛宕坂の石畳を上ると、初音ヶ原の台地に松並木がまっすぐ続く。道の両側に 28 里の一里塚。北に富士",
  "km": [
   -28.98,
   -26.85
  ],
  "gates": null,
  "start": "namiki",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "hashi",
    "label": "山田川の橋"
   },
   {
    "key": "atago",
    "label": "愛宕社の鳥居"
   },
   {
    "key": "saka",
    "label": "愛宕坂を上る"
   },
   {
    "key": "namiki",
    "label": "松並木"
   },
   {
    "key": "ichirizuka",
    "label": "錦田の一里塚"
   },
   {
    "key": "fuji",
    "label": "初音ヶ原の富士"
   },
   {
    "key": "hatsune",
    "label": "初音ヶ原の石畳"
   },
   {
    "key": "yata",
    "label": "谷田村の松並木"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "場面の端",
    "ll": [
     138.929698,
     35.122809
    ],
    "out": [
     138.9296,
     35.122767
    ],
    "km": -28.94
   },
   "edo": {
    "side": "edo",
    "label": "場面の端",
    "ll": [
     138.946758,
     35.133163
    ],
    "out": [
     138.946859,
     35.1332
    ],
    "km": -26.88
   }
  },
  "mb": 2.1
 },
 {
  "key": "yamanaka",
  "kind": "道中",
  "title": "山中新田と笹原",
  "lead": "こわめし坂の石畳を上って笹原新田へ。一里塚と松並木を過ぎ、富士と駿河湾を見わたす上長坂を上って、山中城の跡のふもとの山中新田まで",
  "km": [
   -24,
   -21
  ],
  "gates": null,
  "start": "mura",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "mura",
    "label": "山中新田の通り"
   },
   {
    "key": "torii",
    "label": "駒形諏訪神社の鳥居"
   },
   {
    "key": "sokan",
    "label": "宗閑寺"
   },
   {
    "key": "jizo",
    "label": "芝切地蔵"
   },
   {
    "key": "sasa",
    "label": "笹やぶの石畳"
   },
   {
    "key": "fuji",
    "label": "富士見平の富士"
   },
   {
    "key": "kaminaga",
    "label": "上長坂を下る"
   },
   {
    "key": "umi",
    "label": "三島と駿河湾を見おろす"
   },
   {
    "key": "ichirizuka",
    "label": "笹原の一里塚"
   },
   {
    "key": "sasahara",
    "label": "笹原新田の通り"
   },
   {
    "key": "miharashi",
    "label": "見晴屋"
   },
   {
    "key": "kowameshi",
    "label": "こわめし坂を上る"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "場面の端",
    "ll": [
     138.973145,
     35.144765
    ],
    "out": [
     138.973046,
     35.144726
    ],
    "km": -23.96
   },
   "edo": {
    "side": "edo",
    "label": "場面の端",
    "ll": [
     138.997102,
     35.158312
    ],
    "out": [
     138.997167,
     35.158385
    ],
    "km": -21.04
   }
  },
  "mb": 3.6
 },
 {
  "key": "hakone-shuku",
  "kind": "宿場",
  "title": "箱根宿と関所",
  "lead": "権現坂を下りきった元箱根から、芦ノ湖ぞいの杉並木を通って箱根の関所をくぐり、箱根宿の町並みへ",
  "km": [
   -16.8,
   -14.3
  ],
  "gates": [
   -16.68,
   -14.38
  ],
  "start": "sugi",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "sugi",
    "label": "杉並木"
   },
   {
    "key": "sekisho",
    "label": "関所の江戸口"
   },
   {
    "key": "obansho",
    "label": "大番所"
   },
   {
    "key": "kyusoku",
    "label": "上番休息所"
   },
   {
    "key": "umaya",
    "label": "厩"
   },
   {
    "key": "tomi",
    "label": "遠見番所から"
   },
   {
    "key": "fuji",
    "label": "湖ばたの富士"
   },
   {
    "key": "gongen",
    "label": "権現坂を下る"
   },
   {
    "key": "shuku",
    "label": "箱根宿"
   },
   {
    "key": "mukozaka",
    "label": "向坂"
   },
   {
    "key": "motohakone",
    "label": "元箱根の茶屋"
   },
   {
    "key": "sainokawara",
    "label": "賽の河原"
   },
   {
    "key": "honjin",
    "label": "本陣の並び"
   },
   {
    "key": "ashikawa",
    "label": "芦川の石仏"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "場面の端",
    "ll": [
     139.020447,
     35.18786
    ],
    "out": [
     139.020337,
     35.18786
    ],
    "km": -16.76
   },
   "edo": {
    "side": "edo",
    "label": "場面の端",
    "ll": [
     139.033444,
     35.203342
    ],
    "out": [
     139.033533,
     35.203394
    ],
    "km": -14.34
   }
  },
  "mb": 2.7
 },
 {
  "key": "amazake",
  "kind": "道中",
  "title": "甘酒茶屋",
  "lead": "元箱根の上の権現坂から、八丁平・二子山の下を通り、天ケ石坂・白水坂の石畳を下って甘酒茶屋（大井平）の茶屋へ。その先の追込坂・猿滑坂まで",
  "km": [
   -14.3,
   -12
  ],
  "gates": null,
  "start": "amazake",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "gongen",
    "label": "権現坂を上る"
   },
   {
    "key": "dohyo",
    "label": "権現坂の道標"
   },
   {
    "key": "futago",
    "label": "八丁平と二子山"
   },
   {
    "key": "tengaishi",
    "label": "天ケ石坂を上る"
   },
   {
    "key": "ishidatami",
    "label": "白水坂を下る"
   },
   {
    "key": "amazake",
    "label": "甘酒茶屋"
   },
   {
    "key": "saruzuberi",
    "label": "猿滑坂を上る"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "場面の端",
    "ll": [
     139.03411,
     35.203763
    ],
    "out": [
     139.034005,
     35.203736
    ],
    "km": -14.26
   },
   "edo": {
    "side": "edo",
    "label": "場面の端",
    "ll": [
     139.056115,
     35.205679
    ],
    "out": [
     139.056175,
     35.205754
    ],
    "km": -12.04
   }
  },
  "mb": 1.6
 },
 {
  "key": "hatajuku",
  "kind": "道中",
  "title": "畑宿",
  "lead": "須雲川から上ってきた石畳の先の畑宿（間の村）。茗荷屋の前を通り、23 里の一里塚から西海子坂・橿木坂の急な坂を上る",
  "km": [
   -12,
   -9.8
  ],
  "gates": null,
  "start": "mura",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "warishi",
    "label": "割石坂を上る"
   },
   {
    "key": "osawa",
    "label": "須雲大沢の橋"
   },
   {
    "key": "mura",
    "label": "畑宿の通り"
   },
   {
    "key": "myogaya",
    "label": "茗荷屋"
   },
   {
    "key": "niwa",
    "label": "茗荷屋の庭"
   },
   {
    "key": "ichirizuka",
    "label": "畑宿の一里塚"
   },
   {
    "key": "sainokachi",
    "label": "西海子坂"
   },
   {
    "key": "kashinoki",
    "label": "橿木坂を上る"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "場面の端",
    "ll": [
     139.056604,
     35.206274
    ],
    "out": [
     139.056517,
     35.20622
    ],
    "km": -11.96
   },
   "edo": {
    "side": "edo",
    "label": "場面の端",
    "ll": [
     139.069898,
     35.217987
    ],
    "out": [
     139.069986,
     35.218041
    ],
    "km": -9.84
   }
  },
  "mb": 2.1
 },
 {
  "key": "yumoto",
  "kind": "道中",
  "title": "湯本",
  "lead": "小田原から箱根への上り口。山崎の坂を下りて早川の三枚橋を渡り、湯本の村を上って、湯本茶屋から箱根の石畳へ",
  "km": [
   -7.45,
   -4.5
  ],
  "gates": null,
  "start": "sanmaibashi",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "yamazaki",
    "label": "山崎の坂を下る"
   },
   {
    "key": "sanmaibashi",
    "label": "三枚橋"
   },
   {
    "key": "kawara",
    "label": "川原から三枚橋"
   },
   {
    "key": "yumotomura",
    "label": "湯本村の通り"
   },
   {
    "key": "soun",
    "label": "早雲寺"
   },
   {
    "key": "shogan",
    "label": "正眼寺"
   },
   {
    "key": "chaya",
    "label": "湯本茶屋"
   },
   {
    "key": "iriguchi",
    "label": "石畳の入口"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "場面の端",
    "ll": [
     139.092919,
     35.225341
    ],
    "out": [
     139.092887,
     35.225255
    ],
    "km": -7.4
   },
   "edo": {
    "side": "edo",
    "label": "場面の端",
    "ll": [
     139.116595,
     35.237754
    ],
    "out": [
     139.116681,
     35.237811
    ],
    "km": -4.54
   }
  },
  "mb": 3
 },
 {
  "key": "odawara-shuku",
  "kind": "宿場",
  "title": "小田原宿",
  "lead": "宿場の場面 ― 箱根へ向かう板橋口の見附から、山角町・筋違橋町・欄干橋町・中宿町・本町・宮前町・高梨町・万町をへて、新宿町の江戸口見附と山王橋まで（約3km）。本陣4、脇本陣4、旅籠95軒。大久保家十一万三千石の城下町で、街道の北には小田原城の堀と天守が見え、道のまん中を小田原用水が流れていた。参勤交代の行列の出発の地",
  "km": [
   -1.55,
   1.5
  ],
  "gates": [
   -1.215,
   1.098
  ],
  "start": "gyoretsu",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "edoguchi",
    "label": "江戸口見附"
   },
   {
    "key": "shinjuku",
    "label": "新宿の曲がり"
   },
   {
    "key": "honjin",
    "label": "本陣"
   },
   {
    "key": "kosatsu",
    "label": "高札場"
   },
   {
    "key": "matsubara",
    "label": "松原神社"
   },
   {
    "key": "uiro",
    "label": "外郎"
   },
   {
    "key": "kamigata",
    "label": "板橋口"
   },
   {
    "key": "hamate",
    "label": "浜手門"
   },
   {
    "key": "hori",
    "label": "三の丸の堀"
   },
   {
    "key": "hakoneguchi",
    "label": "箱根口門"
   },
   {
    "key": "tenshu",
    "label": "天守を望む"
   },
   {
    "key": "ote",
    "label": "大手門"
   },
   {
    "key": "gyoretsu",
    "label": "大手門を出る"
   },
   {
    "key": "masugata",
    "label": "大手の枡形"
   },
   {
    "key": "shiro",
    "label": "城の俯瞰"
   },
   {
    "key": "dogane",
    "label": "銅門の枡形"
   },
   {
    "key": "goten",
    "label": "二の丸御殿"
   },
   {
    "key": "tokiwagi",
    "label": "常盤木門"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "上方見附（板橋口）",
    "ll": [
     139.147754,
     35.246316
    ],
    "out": [
     139.147649,
     35.246343
    ],
    "km": -1.22
   },
   "edo": {
    "side": "edo",
    "label": "江戸口見附（山王口）",
    "ll": [
     139.167984,
     35.254649
    ],
    "out": [
     139.168074,
     35.254701
    ],
    "km": 1.08
   }
  },
  "mb": 5.6
 },
 {
  "key": "sakawa",
  "kind": "道中",
  "title": "酒匂川の徒歩渡し",
  "lead": "道中の場面 ― 小田原宿の江戸口見附を出て山王橋を渡り、山王原村・網一色村の家並みから松並木の先の酒匂川へ。橋も舟もない川を、川越し人足の肩車や輦台で渡る（冬は仮橋）。向こう岸は酒匂村",
  "km": [
   1.06,
   3.8
  ],
  "gates": null,
  "start": "mitsuke",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "mitsuke",
    "label": "江戸口見附"
   },
   {
    "key": "amiisshiki",
    "label": "網一色村"
   },
   {
    "key": "kawara",
    "label": "西の川原"
   },
   {
    "key": "kawagoshi",
    "label": "川越し"
   },
   {
    "key": "sakawa",
    "label": "東の岸から"
   },
   {
    "key": "sakawamura",
    "label": "酒匂村"
   },
   {
    "key": "oiso",
    "label": "村の東の端"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "小田原宿 江戸口見附（山王口）",
    "where": "小田原宿 江戸口見附（山王口）",
    "near_m": 15,
    "hint": "見附の先は小田原宿",
    "ll": [
     139.167959,
     35.254693
    ],
    "out": [
     139.167859,
     35.254655
    ],
    "km": 1.08
   },
   "edo": {
    "side": "edo",
    "label": "場面の端",
    "ll": [
     139.191068,
     35.26739
    ],
    "out": [
     139.191168,
     35.267428
    ],
    "km": 3.76
   }
  },
  "mb": 3
 },
 {
  "key": "oiso-shuku",
  "kind": "宿場",
  "title": "大磯宿",
  "lead": "宿場の場面 ― 上方見附から江戸見附まで約1.3km。本陣3・問屋場2・高札場、旅籠66軒の町並みと、海側の下町",
  "km": [
   15.6,
   17.45
  ],
  "gates": [
   15.9,
   17.2
  ],
  "start": "honjin",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "kamigata",
    "label": "上方見附"
   },
   {
    "key": "kosatsu",
    "label": "高札場・鴫立沢"
   },
   {
    "key": "honjin",
    "label": "本陣の前"
   },
   {
    "key": "toiya",
    "label": "北組問屋場"
   },
   {
    "key": "toraishi",
    "label": "虎御石・延台寺"
   },
   {
    "key": "shimomachi",
    "label": "下町の通り"
   },
   {
    "key": "hama",
    "label": "浜の舟"
   },
   {
    "key": "edo",
    "label": "江戸見附"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "上方見附",
    "ll": [
     139.309051,
     35.307942
    ],
    "out": [
     139.308941,
     35.307949
    ],
    "km": 15.92
   },
   "edo": {
    "side": "edo",
    "label": "江戸見附",
    "ll": [
     139.318842,
     35.313339
    ],
    "out": [
     139.318893,
     35.313419
    ],
    "km": 17.18
   }
  },
  "mb": 1.7
 },
 {
  "key": "oiso",
  "kind": "道中",
  "title": "化粧坂",
  "lead": "道中の場面 ― 大磯宿の江戸見附を出て、化粧坂の松並木と一里塚を過ぎ、高麗山のふもとの高麗村を通って花水川を渡る",
  "km": [
   17.17,
   19.02
  ],
  "gates": null,
  "start": "kewaizaka",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "kewaizaka",
    "label": "化粧坂の松並木"
   },
   {
    "key": "ichirizuka",
    "label": "化粧坂の一里塚"
   },
   {
    "key": "koraimura",
    "label": "高麗村"
   },
   {
    "key": "hanamizu",
    "label": "花水橋の上"
   },
   {
    "key": "nawate",
    "label": "古花水の土橋"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "大磯宿 江戸見附",
    "where": "大磯宿 江戸見附",
    "near_m": 15,
    "hint": "見附の先は大磯宿",
    "ll": [
     139.318825,
     35.313348
    ],
    "out": [
     139.318769,
     35.31327
    ],
    "km": 17.18
   },
   "edo": {
    "side": "edo",
    "label": "平塚宿 上方見附",
    "where": "平塚宿 上方見附",
    "near_m": 15,
    "hint": "見附の先は平塚宿",
    "ll": [
     139.331879,
     35.325495
    ],
    "out": [
     139.331935,
     35.325572
    ],
    "km": 19.02
   }
  },
  "mb": 2.2
 },
 {
  "key": "hiratsuka-shuku",
  "kind": "宿場",
  "title": "平塚宿",
  "lead": "宿場の場面 ― 上方見附から江戸見附まで約1.2km（民家の並ぶ長さ 九町五間）。本陣1・脇本陣1・問屋場2・高札場、旅籠54軒の町並みと、寺へ向かう裏の横丁",
  "km": [
   18.8,
   20.45
  ],
  "gates": [
   19,
   20.2
  ],
  "start": "honjin",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "kamigata",
    "label": "上方見附"
   },
   {
    "key": "honjin",
    "label": "本陣の前"
   },
   {
    "key": "kosatsu",
    "label": "高札場・脇本陣"
   },
   {
    "key": "yokocho",
    "label": "裏の横丁・教善寺"
   },
   {
    "key": "edo",
    "label": "江戸見附"
   },
   {
    "key": "koma",
    "label": "高麗山を望む"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "上方見附",
    "ll": [
     139.331879,
     35.325495
    ],
    "out": [
     139.331823,
     35.325418
    ],
    "km": 19.02
   },
   "edo": {
    "side": "edo",
    "label": "江戸見附",
    "ll": [
     139.343939,
     35.328819
    ],
    "out": [
     139.344045,
     35.328842
    ],
    "km": 20.18
   }
  },
  "mb": 1.1
 },
 {
  "key": "banyu",
  "kind": "道中",
  "title": "馬入の渡し",
  "lead": "道中の場面 ― 平塚宿の江戸見附を出て、平塚新宿と平塚八幡宮の鳥居の前を過ぎ、松並木から馬入村へ。相模川の下流の馬入川を渡し舟で渡る（馬船も行き来する）。川越しに富士と大山。向こう岸は柳島村の舟着きから中島村へ",
  "km": [
   20.06,
   23.15
  ],
  "gates": null,
  "start": "mitsuke",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "mitsuke",
    "label": "平塚の江戸見附"
   },
   {
    "key": "shinjuku",
    "label": "平塚新宿"
   },
   {
    "key": "hachiman",
    "label": "平塚八幡宮の鳥居"
   },
   {
    "key": "ichirizuka",
    "label": "馬入の一里塚"
   },
   {
    "key": "banyumura",
    "label": "馬入村"
   },
   {
    "key": "watashiba",
    "label": "馬入の渡し場"
   },
   {
    "key": "fuji",
    "label": "富士と大山"
   },
   {
    "key": "nakajima",
    "label": "中島村"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "平塚宿 江戸見附",
    "where": "平塚宿 江戸見附",
    "near_m": 15,
    "hint": "見附の先は平塚宿",
    "ll": [
     139.343939,
     35.328819
    ],
    "out": [
     139.343833,
     35.328796
    ],
    "km": 20.18
   },
   "edo": {
    "side": "edo",
    "label": "場面の端",
    "ll": [
     139.375748,
     35.332872
    ],
    "out": [
     139.375857,
     35.332883
    ],
    "km": 23.12
   }
  },
  "mb": 1.8
 },
 {
  "key": "nango",
  "kind": "道中",
  "title": "南湖の左富士",
  "lead": "道中の場面 ― 下町屋から鶴嶺八幡宮の松の参道の口、鳥井戸橋を渡って南湖の立場の茶屋町へ。十間坂の松並木を上って茅ヶ崎の一里塚まで。京へ向かう旅人には道の左に富士が見えた（南湖の左富士）。江戸へ向かう行列は振り返って見る",
  "km": [
   24.2,
   26.45
  ],
  "gates": null,
  "start": "toriido",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "toriido",
    "label": "鳥井戸橋"
   },
   {
    "key": "hidarifuji",
    "label": "左富士"
   },
   {
    "key": "sando",
    "label": "八幡宮の参道"
   },
   {
    "key": "tsurumine",
    "label": "鶴嶺八幡宮"
   },
   {
    "key": "ike",
    "label": "池と太鼓橋"
   },
   {
    "key": "yokosando",
    "label": "横参道"
   },
   {
    "key": "jokoin",
    "label": "常光院"
   },
   {
    "key": "chayamachi",
    "label": "南湖の茶屋町"
   },
   {
    "key": "jikkenzaka",
    "label": "十間坂"
   },
   {
    "key": "ichirizuka",
    "label": "茅ヶ崎の一里塚"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "場面の端",
    "ll": [
     139.38777,
     35.332073
    ],
    "out": [
     139.387695,
     35.332139
    ],
    "km": 24.24
   },
   "edo": {
    "side": "edo",
    "label": "場面の端",
    "ll": [
     139.408447,
     35.333943
    ],
    "out": [
     139.408553,
     35.333966
    ],
    "km": 26.42
   }
  },
  "mb": 1.5
 },
 {
  "key": "fujisawa-shuku",
  "kind": "宿場",
  "title": "藤沢宿",
  "lead": "宿場の場面 ― 上方見附から、大鋸橋で境川を渡り、遊行寺坂の江戸見附まで約1.3km。本陣1・脇本陣2・問屋場2、旅籠45軒",
  "km": [
   32.8,
   34.95
  ],
  "gates": [
   33.09,
   34.47
  ],
  "start": "honjin",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "kamigata",
    "label": "上方見附"
   },
   {
    "key": "honjin",
    "label": "本陣の前"
   },
   {
    "key": "hashi",
    "label": "大鋸橋・高札場"
   },
   {
    "key": "hiroko",
    "label": "遊行寺の参道"
   },
   {
    "key": "iroha",
    "label": "いろは坂"
   },
   {
    "key": "hondo",
    "label": "遊行寺の本堂"
   },
   {
    "key": "yugyoji",
    "label": "遊行寺の俯瞰"
   },
   {
    "key": "edo",
    "label": "江戸見附"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "上方見附",
    "ll": [
     139.475863,
     35.347052
    ],
    "out": [
     139.475759,
     35.347022
    ],
    "km": 33.1
   },
   "edo": {
    "side": "edo",
    "label": "江戸見附",
    "ll": [
     139.488978,
     35.347749
    ],
    "out": [
     139.489038,
     35.347824
    ],
    "km": 34.46
   }
  },
  "mb": 1.9
 },
 {
  "key": "totsuka-shuku",
  "kind": "宿場",
  "title": "戸塚宿",
  "lead": "宿場の場面 ― 大坂の下の上方見附から、八坂神社の前の鎌倉道の分かれ、吉田大橋で柏尾川を渡り、吉田町の江戸方見附まで約2.3km。本陣2・脇本陣3、旅籠75軒。江戸を発った旅人の最初の泊りの宿",
  "km": [
   40.35,
   43.5
  ],
  "gates": [
   40.79,
   43.1
  ],
  "start": "honjin",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "kamigata",
    "label": "上方見附・大坂"
   },
   {
    "key": "hachiman",
    "label": "富塚八幡宮"
   },
   {
    "key": "yasaka",
    "label": "八坂神社"
   },
   {
    "key": "kosatsu",
    "label": "高札場・鎌倉道の口"
   },
   {
    "key": "honjin",
    "label": "沢辺本陣の門"
   },
   {
    "key": "uchida",
    "label": "内田本陣の門"
   },
   {
    "key": "toiya",
    "label": "問屋場・脇本陣"
   },
   {
    "key": "seigen",
    "label": "清源院"
   },
   {
    "key": "hashi",
    "label": "吉田大橋"
   },
   {
    "key": "kamakura",
    "label": "大橋のたもと"
   },
   {
    "key": "ichirizuka",
    "label": "吉田の一里塚"
   },
   {
    "key": "edo",
    "label": "江戸見附"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "上方見附",
    "ll": [
     139.526962,
     35.39293
    ],
    "out": [
     139.526852,
     35.392921
    ],
    "km": 40.8
   },
   "edo": {
    "side": "edo",
    "label": "江戸見附",
    "ll": [
     139.539041,
     35.408647
    ],
    "out": [
     139.539103,
     35.408721
    ],
    "km": 43.08
   }
  },
  "mb": 2.7
 },
 {
  "key": "gontazaka",
  "kind": "道中",
  "title": "権太坂",
  "lead": "道中の場面 ― 品濃の一里塚を過ぎ、焼餅坂を上って相模と武蔵の国境・境木の立場へ。権太坂を下り、今井川ぞいに保土ヶ谷宿の上方見附まで",
  "km": [
   46.75,
   50.31
  ],
  "gates": null,
  "start": "sakaigi",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "ichirizuka",
    "label": "品濃の一里塚"
   },
   {
    "key": "yakimochi",
    "label": "焼餅坂"
   },
   {
    "key": "sakaigi",
    "label": "境木の立場"
   },
   {
    "key": "jizo",
    "label": "境木地蔵"
   },
   {
    "key": "gonta_top",
    "label": "権太坂を下る"
   },
   {
    "key": "gonta_bottom",
    "label": "権太坂を見上げる"
   },
   {
    "key": "motomachi",
    "label": "元町"
   },
   {
    "key": "motomachibashi",
    "label": "元町橋"
   },
   {
    "key": "imai",
    "label": "今井川ぞい"
   },
   {
    "key": "mitsuke",
    "label": "保土ヶ谷宿へ"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "場面の端",
    "ll": [
     139.563137,
     35.430508
    ],
    "out": [
     139.563117,
     35.43042
    ],
    "km": 46.8
   },
   "edo": {
    "side": "edo",
    "label": "保土ヶ谷宿 上方見附",
    "where": "保土ヶ谷宿 上方見附",
    "near_m": 15,
    "hint": "見附の先は保土ヶ谷宿",
    "ll": [
     139.589957,
     35.445223
    ],
    "out": [
     139.590063,
     35.445198
    ],
    "km": 50.28
   }
  },
  "mb": 2.9
 },
 {
  "key": "hodogaya-shuku",
  "kind": "宿場",
  "title": "保土ヶ谷宿",
  "lead": "宿場の場面 ― 今井川ぞいの上方見附から、苅部本陣の角で折れ、帷子橋で帷子川を渡って、江戸方見附まで十九町（約2.1km）。本陣1・脇本陣3、旅籠67軒。権太坂をひかえた宿",
  "km": [
   49.95,
   52.75
  ],
  "gates": [
   50.278,
   52.43
  ],
  "start": "honjin",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "kamigata",
    "label": "上方見附・一里塚"
   },
   {
    "key": "chaya",
    "label": "茶屋本陣"
   },
   {
    "key": "waki",
    "label": "脇本陣・本金子屋"
   },
   {
    "key": "honjin",
    "label": "苅部本陣の門"
   },
   {
    "key": "kanazawa",
    "label": "金沢横丁"
   },
   {
    "key": "toiya",
    "label": "問屋場・助郷会所"
   },
   {
    "key": "nakanohashi",
    "label": "中之橋"
   },
   {
    "key": "tera",
    "label": "見光寺の参道"
   },
   {
    "key": "hashi",
    "label": "帷子橋"
   },
   {
    "key": "tenno",
    "label": "牛頭天王社"
   },
   {
    "key": "edo",
    "label": "江戸方見附"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "上方見附",
    "ll": [
     139.589957,
     35.445223
    ],
    "out": [
     139.589851,
     35.445248
    ],
    "km": 50.28
   },
   "edo": {
    "side": "edo",
    "label": "江戸方見附",
    "ll": [
     139.604716,
     35.456452
    ],
    "out": [
     139.604762,
     35.456534
    ],
    "km": 52.42
   }
  },
  "mb": 2.3
 },
 {
  "key": "kanagawa-shuku",
  "kind": "宿場",
  "title": "神奈川宿",
  "lead": "宿場の場面 ― 袖ヶ浦の海を見下ろす台町の茶屋から、青木町、滝の橋、神奈川町をへて、長延寺の前の江戸方見附まで（約2.5km）。本陣2、旅籠58軒。道の海側はすぐ浜だった、湊の宿",
  "km": [
   54.3,
   57.4
  ],
  "gates": [
   54.632,
   57.098
  ],
  "start": "ishii",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "kamigata",
    "label": "上方見附"
   },
   {
    "key": "dai",
    "label": "台町の茶屋"
   },
   {
    "key": "sode",
    "label": "袖ヶ浦を見下ろす"
   },
   {
    "key": "ichiri",
    "label": "一里塚・飯綱社"
   },
   {
    "key": "susaki",
    "label": "洲崎明神"
   },
   {
    "key": "funatsuki",
    "label": "舟着き場"
   },
   {
    "key": "suzuki",
    "label": "鈴木本陣"
   },
   {
    "key": "hashi",
    "label": "滝の橋"
   },
   {
    "key": "ishii",
    "label": "石井本陣"
   },
   {
    "key": "hama",
    "label": "浜の通り"
   },
   {
    "key": "ryoshi",
    "label": "猟師町の浜"
   },
   {
    "key": "takigawa",
    "label": "滝の川ぞいの寺"
   },
   {
    "key": "soko",
    "label": "宗興寺・大井戸"
   },
   {
    "key": "kumano",
    "label": "熊野社・金蔵院"
   },
   {
    "key": "edo",
    "label": "江戸方見附"
   },
   {
    "key": "shinjuku",
    "label": "新宿村"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "上方見附",
    "ll": [
     139.620685,
     35.469985
    ],
    "out": [
     139.620577,
     35.469966
    ],
    "km": 54.64
   },
   "edo": {
    "side": "edo",
    "label": "江戸方見附",
    "ll": [
     139.64139,
     35.481454
    ],
    "out": [
     139.641472,
     35.481514
    ],
    "km": 57.08
   }
  },
  "mb": 3.1
 },
 {
  "key": "kawasaki-shuku",
  "kind": "宿場",
  "title": "川崎宿",
  "lead": "宿場の場面 ― 八丁畷の松並木から京口の土居をくぐり、小土呂・砂子・新宿・久根崎をへて、六郷川の渡し場まで（約1.6km）。本陣2、旅籠72軒。川崎宿が請け負った六郷の渡し舟が、川を行き来する",
  "km": [
   64.4,
   66.65
  ],
  "gates": [
   64.692,
   66.236
  ],
  "start": "tanaka",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "kyoguchi",
    "label": "京口"
   },
   {
    "key": "kodoro",
    "label": "小土呂橋"
   },
   {
    "key": "sato",
    "label": "佐藤本陣"
   },
   {
    "key": "kosatsu",
    "label": "高札場・問屋場"
   },
   {
    "key": "sozanji",
    "label": "宗三寺"
   },
   {
    "key": "tanaka",
    "label": "田中本陣"
   },
   {
    "key": "sanno",
    "label": "山王社"
   },
   {
    "key": "mannenya",
    "label": "万年屋・大師道"
   },
   {
    "key": "edoguchi",
    "label": "江戸口"
   },
   {
    "key": "watashi",
    "label": "六郷の渡し"
   },
   {
    "key": "taigan",
    "label": "向こう岸から"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "京口",
    "ll": [
     139.696791,
     35.526264
    ],
    "out": [
     139.696699,
     35.526214
    ],
    "km": 64.7
   },
   "edo": {
    "side": "edo",
    "label": "六郷川の向こう岸（八幡塚村）",
    "hint": "渡し舟で六郷川を渡った先です",
    "ll": [
     139.709562,
     35.538282
    ],
    "out": [
     139.70953,
     35.538368
    ],
    "km": 66.62
   }
  },
  "mb": 1.8
 },
 {
  "key": "omori",
  "kind": "道中",
  "title": "鈴ヶ森",
  "lead": "道中の場面 ― 海苔の大森村を抜け、浜ぞいの道を鈴ヶ森へ。立会川の浜川橋を渡り、浜川・鮫洲の家並みから品川宿の上方見附まで",
  "km": [
   71.12,
   75.08
  ],
  "gates": null,
  "start": "omori",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "ichirizuka",
    "label": "大森の一里塚"
   },
   {
    "key": "omori",
    "label": "大森村"
   },
   {
    "key": "wachusan",
    "label": "和中散"
   },
   {
    "key": "nori",
    "label": "海苔ひびの海"
   },
   {
    "key": "kaido",
    "label": "浜ぞいの道"
   },
   {
    "key": "suzugamori",
    "label": "鈴ヶ森"
   },
   {
    "key": "hamakawa",
    "label": "浜川橋"
   },
   {
    "key": "samezu",
    "label": "鮫洲"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "場面の端",
    "ll": [
     139.733659,
     35.573314
    ],
    "out": [
     139.733597,
     35.57324
    ],
    "km": 71.16
   },
   "edo": {
    "side": "edo",
    "label": "品川宿 上方見附",
    "where": "品川宿 上方見附",
    "near_m": 15,
    "hint": "見附の先は品川宿",
    "ll": [
     139.743905,
     35.606367
    ],
    "out": [
     139.743932,
     35.606454
    ],
    "km": 75.06
   }
  },
  "mb": 2.8
 },
 {
  "key": "shinagawa-shuku",
  "kind": "宿場",
  "title": "品川宿",
  "lead": "宿場の場面 ― 鮫洲の海ぞいの道から上方の土居をくぐり、南品川宿・品川橋・北品川宿・歩行新宿をへて、八ツ山の下の江戸方の土居まで（約2.6km）。本陣1、脇本陣2、旅籠93軒。道の東はすぐ品川の海で、目黒川は北品川の裏を流れて海へ出ていた。東海道の最初の宿",
  "km": [
   74.78,
   77.4
  ],
  "gates": [
   75.042,
   77.108
  ],
  "start": "honjin",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "kamigata",
    "label": "上方見附"
   },
   {
    "key": "kaianji",
    "label": "海晏寺"
   },
   {
    "key": "honsenji",
    "label": "品川寺"
   },
   {
    "key": "rokujizo",
    "label": "江戸六地蔵・釜屋"
   },
   {
    "key": "toiyaba",
    "label": "問屋場"
   },
   {
    "key": "ebara",
    "label": "荏原神社"
   },
   {
    "key": "hashi",
    "label": "品川橋"
   },
   {
    "key": "honjin",
    "label": "本陣"
   },
   {
    "key": "jinja",
    "label": "品川神社"
   },
   {
    "key": "sagami",
    "label": "土蔵相模"
   },
   {
    "key": "susaki",
    "label": "洲崎"
   },
   {
    "key": "benten",
    "label": "洲崎弁天・鯨塚"
   },
   {
    "key": "umi",
    "label": "品川の海"
   },
   {
    "key": "yatsuyama",
    "label": "八ツ山から"
   },
   {
    "key": "takanawa",
    "label": "高輪へ"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "上方見附",
    "ll": [
     139.743905,
     35.606367
    ],
    "out": [
     139.743877,
     35.60628
    ],
    "km": 75.06
   },
   "edo": {
    "side": "edo",
    "label": "江戸方見附",
    "near_m": 15,
    "hint": "見附の先は高輪大木戸",
    "ll": [
     139.73953,
     35.623426
    ],
    "out": [
     139.739509,
     35.623514
    ],
    "km": 77.1
   }
  },
  "mb": 2.2
 },
 {
  "key": "takanawa",
  "kind": "道中",
  "title": "高輪大木戸",
  "lead": "道中の場面 ― 品川宿の江戸方見附（八ツ山）を出て、海ぎわの道を北へ。山側に茶屋の家並み、海側は石垣の護岸に葭簀張りの水茶屋が続く高輪の茶屋町から、道の両側に石垣を築いた高輪大木戸をくぐって江戸の町（芝田町）へ",
  "km": [
   77.07,
   79.22
  ],
  "gates": null,
  "start": "okido",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "yatsuyama",
    "label": "八ツ山の下"
   },
   {
    "key": "kido",
    "label": "南町の木戸"
   },
   {
    "key": "chaya",
    "label": "水茶屋の並び"
   },
   {
    "key": "umi",
    "label": "海から見る"
   },
   {
    "key": "takadai",
    "label": "高台の寺"
   },
   {
    "key": "tozenji",
    "label": "東禅寺"
   },
   {
    "key": "sengakuji",
    "label": "泉岳寺"
   },
   {
    "key": "kurumacho",
    "label": "車町"
   },
   {
    "key": "ushimachi",
    "label": "牛町"
   },
   {
    "key": "okido",
    "label": "高輪大木戸"
   },
   {
    "key": "edo",
    "label": "江戸の側から"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "品川宿 江戸方見附",
    "where": "品川宿 江戸方見附",
    "near_m": 15,
    "hint": "見附の先は品川宿",
    "ll": [
     139.73953,
     35.623426
    ],
    "out": [
     139.739551,
     35.623338
    ],
    "km": 77.1
   },
   "edo": {
    "side": "edo",
    "label": "場面の端",
    "ll": [
     139.741397,
     35.641165
    ],
    "out": [
     139.741436,
     35.64125
    ],
    "km": 79.16
   }
  },
  "mb": 1.9
 },
 {
  "key": "shiba",
  "kind": "江戸",
  "title": "芝田町",
  "lead": "江戸の町 ― 高輪大木戸の北から、芝田町（元札の辻〈もとの高札場の跡〉のあたり）・本芝をへて金杉橋まで（約1.9km）。街道の海側は芝浦の海、山側には寺と大名屋敷が続く。町割りは尾張屋版江戸切絵図「芝高輪辺絵図」から",
  "km": [
   79.22,
   81.07
  ],
  "gates": null,
  "start": "tamachi",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "tamachi",
    "label": "芝田町"
   },
   {
    "key": "teramachi",
    "label": "山側の寺町"
   },
   {
    "key": "honshiba",
    "label": "本芝"
   },
   {
    "key": "umi",
    "label": "芝浦の海"
   },
   {
    "key": "kanesugi",
    "label": "金杉橋"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "場面の端",
    "ll": [
     139.74115,
     35.641017
    ],
    "out": [
     139.741116,
     35.640931
    ],
    "km": 79.14
   },
   "edo": {
    "side": "edo",
    "label": "金杉橋",
    "near_m": 16,
    "hint": "金杉橋を渡ると浜松町",
    "ll": [
     139.754298,
     35.653315
    ],
    "out": [
     139.754314,
     35.653404
    ],
    "km": 81.08
   }
  },
  "mb": 5.4
 },
 {
  "key": "hamamatsucho",
  "kind": "江戸",
  "title": "浜松町",
  "lead": "江戸の町 ― 汐留川の新橋（芝口橋）を渡って、源助町・露月町・宇田川町・浜松町をへて金杉橋まで（約1.8km）。山側に増上寺の大門と芝神明、海側に小田原藩大久保家の上屋敷（行列の着く所）がある。町割りは尾張屋版江戸切絵図「芝愛宕下絵図」から",
  "km": [
   81.07,
   82.82
  ],
  "gates": null,
  "start": "hamamatsucho",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "shinbashi",
    "label": "新橋"
   },
   {
    "key": "hamamatsucho",
    "label": "浜松町"
   },
   {
    "key": "daimon",
    "label": "増上寺の大門"
   },
   {
    "key": "kamiyashiki",
    "label": "上屋敷"
   },
   {
    "key": "kanesugi",
    "label": "金杉橋"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "金杉橋",
    "near_m": 16,
    "hint": "金杉橋を渡ると本芝",
    "ll": [
     139.754408,
     35.652993
    ],
    "out": [
     139.754404,
     35.652903
    ],
    "km": 81.04
   },
   "edo": {
    "side": "edo",
    "label": "新橋",
    "near_m": 16,
    "hint": "新橋を渡ると尾張町・京橋",
    "ll": [
     139.761152,
     35.667872
    ],
    "out": [
     139.761183,
     35.667959
    ],
    "km": 82.84
   }
  },
  "mb": 5.7
 },
 {
  "key": "kyobashi",
  "kind": "江戸",
  "title": "日本橋と京橋",
  "lead": "江戸の町 ― 日本橋を南へ渡り、通一丁目から京橋を越えて、新両替町（銀座）・尾張町をへて汐留川の新橋まで（約2.2km）。通町筋の南の続きで、大店が並ぶ。京橋のたもとには大根河岸・竹河岸。町割りは尾張屋版江戸切絵図「築地八町堀日本橋南絵図」から",
  "km": [
   82.82,
   85.04
  ],
  "gates": null,
  "start": "tori1",
  "views": [
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "tori1",
    "label": "日本橋の南"
   },
   {
    "key": "kyobashi",
    "label": "京橋"
   },
   {
    "key": "ginza",
    "label": "新両替町"
   },
   {
    "key": "owaricho",
    "label": "尾張町"
   },
   {
    "key": "shinbashi",
    "label": "新橋"
   }
  ],
  "exits": {
   "kamigata": {
    "side": "kamigata",
    "label": "新橋",
    "near_m": 16,
    "hint": "新橋を渡ると芝口・浜松町",
    "ll": [
     139.760949,
     35.66737
    ],
    "out": [
     139.760877,
     35.667301
    ],
    "km": 82.8
   },
   "edo": {
    "side": "edo",
    "label": "日本橋",
    "near_m": 16,
    "hint": "日本橋を渡ると室町・今川橋",
    "ll": [
     139.774385,
     35.683763
    ],
    "out": [
     139.774389,
     35.683853
    ],
    "km": 85
   }
  },
  "mb": 11.1
 },
 {
  "key": "",
  "kind": "江戸の町",
  "title": "日本橋の北",
  "lead": "江戸の町 ― 日本橋から今川橋まで、通町筋の約750m。熈代勝覧（文化2年〈1805〉ごろ）に描かれた町並み",
  "km": [
   85.05,
   85.8
  ],
  "gates": null,
  "start": "echigo",
  "views": [
   {
    "key": "walk",
    "label": "歩く"
   },
   {
    "key": "overview",
    "label": "俯瞰"
   },
   {
    "key": "nihonbashi",
    "label": "日本橋の上"
   },
   {
    "key": "echigo",
    "label": "越後屋の前"
   },
   {
    "key": "imagawa",
    "label": "今川橋"
   },
   {
    "key": "kashi",
    "label": "日本橋川の河岸"
   }
  ],
  "exits": {
   "kamigata": {
    "label": "日本橋",
    "km": 85.05,
    "bridge": "日本橋"
   },
   "edo": null
  },
  "data": "data/edo/",
  "mb": 10.9
 }
];
