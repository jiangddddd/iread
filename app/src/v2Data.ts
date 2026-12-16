export interface SourceAnchor {
  chapterIndex: number
  blockId: string
  start: number
  end: number
  quote: string
}

export interface ReaderBlock {
  id: string
  text: string
}

export interface SampleChapter {
  id: string
  title: string
  unit: string
  duration: string
  blocks: ReaderBlock[]
}

export interface Insight {
  id: string
  question: string
  judgment: string
  explanation: string
  example: string
  boundary: string
  source: SourceAnchor
}

export const sampleChapters: SampleChapter[] = [
  {
    id: 'ch1-v2',
    title: '第一章 收据上的数字',
    unit: '看见已经发生的成本',
    duration: '1 分钟',
    blocks: [
      {
        id: 'S01',
        text: '林乔把那张六百元的收据压在桌角。课程已经听了三节，她却越来越确定，里面的布光方法并不适合自己想拍的家庭照片。下个周六还要不要继续，她一直没有答案。',
      },
      {
        id: 'S02',
        text: '收据记录的是已经发生的选择，而周六还没有被用掉。把这两件事分开，才有机会看清：接下来的两小时，究竟应该交给什么。',
      },
    ],
  },
  {
    id: 'ch2-v3',
    title: '第二章 她拿出一张纸',
    unit: '比较仍然拥有的选择',
    duration: '1 分钟',
    blocks: [
      {
        id: 'S03',
        text: '林乔买的是早鸟班。她拿出一张纸，在左边写“再听两小时布光课”，右边写“今天就去客厅试拍”。她挪开茶几，拉开窗帘，让女儿沿窗边跑了两趟。第一张脸是黑的，第二张表情清楚了，手还在画面里拖出一条影子。她终于知道自己想找的下一课叫什么了。',
      },
      {
        id: 'S04',
        text: '继续听课和出门试拍都不是必须坚持的义务，而是此刻可以比较的方案。真正重要的，不是哪一个更像“有始有终”，而是哪一个更能帮助她解决眼前的问题。',
      },
    ],
  },
  {
    id: 'ch3-v1',
    title: '第三章 下一个周六',
    unit: '把判断变成行动',
    duration: '1 分钟',
    blocks: [
      {
        id: 'S05',
        text: '她在纸上写下新的安排：先用二十分钟试拍，再列出三个最不清楚的问题。如果课程能回答，就找出对应片段；如果不能，就把时间留给另一份更合适的练习。',
      },
      {
        id: 'S06',
        text: '放下一段不合适的内容，并不等于否认过去的自己。有时，它只是承认今天的目标已经变得更清楚。',
      },
    ],
  },
]

export const sampleInsights: Insight[] = [
  {
    id: 'P01',
    question: '花了钱的课，一定要学完吗？',
    judgment: '已经支付的费用，不应该独自决定你的下一步。',
    explanation: '付款发生在过去，而接下来的时间仍然可以由你安排。判断要不要继续时，需要比较的是今后的收益与代价，而不是只盯着收据上的数字。',
    example: '同样花六百元买课，一个人想系统转行，一个人只想改善家庭照片。即使课程完全相同，他们继续学习的理由也可以不同。',
    boundary: '这不是鼓励轻易放弃。如果课程有明确的阶段要求，或你正需要完整训练，坚持仍然可能是更好的选择。',
    source: { chapterIndex: 0, blockId: 'S01', start: 5, end: 8, quote: '六百元' },
  },
  {
    id: 'P02',
    question: '觉得不合适，是自己的问题吗？',
    judgment: '先分清“暂时有困难”和“内容与目标不匹配”。',
    explanation: '学习遇到阻力并不罕见，但阻力不一定意味着必须原路坚持。写下你想解决的问题，再核对课程能够提供什么，比笼统地责备自己更有帮助。',
    example: '想拍清楚好动的孩子，却一直听影棚布光，可能缺少的是移动场景下的对焦与用光练习，而不是更多自律。',
    boundary: '如果还没有尝试课程建议的练习，可以先做一次小实验，再判断它是否适合自己。',
    source: { chapterIndex: 0, blockId: 'S02', start: 0, end: 10, quote: '收据记录的是已经发生' },
  },
  {
    id: 'P03',
    question: '腾出来的两小时能做什么？',
    judgment: '把最好的可行替代方案写出来，才容易看清继续的代价。',
    explanation: '同样一个周六，听课可以学到布光，试拍可以暴露具体问题。哪一个更有用，取决于你最想解决的事。休息也可以是一个正当选择。',
    example: '林乔把“再听两小时布光课”和“今天就去客厅试拍”写在同一张纸上。比较之后，她发现自己更需要一次真实拍摄，而不是马上增加新知识。',
    boundary: '替代方案要具体、可执行。“做点更有用的事”不是方案，“在客厅试拍二十分钟”才是。',
    source: { chapterIndex: 1, blockId: 'S03', start: 9, end: 15, quote: '她拿出一张纸' },
  },
  {
    id: 'P04',
    question: '已经学的三节有没有用？',
    judgment: '学过的内容可以保留价值，即使你不继续学完整门课。',
    explanation: '结束学习不等于把过去的收获清零。可以记下已经理解的一点、仍没解决的一个问题，让前面的时间转化为下一次选择的依据。',
    example: '林乔已经知道柔和光线的重要性。即使不再继续，她也可以带着这个认识去观察家里的窗户和拍摄时间。',
    boundary: '如果后续内容会改变前面的理解，可以先查看目录或试读相关章节，避免只凭局部下结论。',
    source: { chapterIndex: 1, blockId: 'S04', start: 0, end: 12, quote: '继续听课和出门试拍都不是' },
  },
  {
    id: 'P05',
    question: '下个周六，怎样重新选择？',
    judgment: '用一次低成本的小实验，代替无休止的犹豫。',
    explanation: '给下一步设定一个足够小、能够观察结果的动作。实验之后，你可以继续、换路或暂停，而不必一次决定整门课的归属。',
    example: '先试拍二十分钟，列出三个最不清楚的问题，再决定课程里是否有值得回看的片段。',
    boundary: '涉及资格要求、长期承诺或重要目标时，小实验只能提供部分信息，还需要结合完整条件判断。',
    source: { chapterIndex: 2, blockId: 'S05', start: 0, end: 10, quote: '她在纸上写下新的安排' },
  },
]

export const sampleQuestions = [
  {
    id: 'sq1',
    type: 'single',
    text: '花六百元买的课听三节后发现不合适，下一步更应该先做什么？',
    options: ['因为付过钱，必须听完整门课', '比较继续听课与其他可行选择的收益和代价', '立刻否定已经学过的内容'],
    answer: 1,
    explanation: '已经支付的费用属于过去，下一步应比较仍然拥有的时间和可选方案。',
    insightIndex: 0,
  },
  {
    id: 'sq2',
    type: 'single',
    text: '想看清继续听课的机会成本，哪种做法最有帮助？',
    options: ['写出一个具体、可执行的替代方案', '反复提醒自己不能浪费钱', '不做比较，直接再听两小时'],
    answer: 0,
    explanation: '具体的替代方案能让继续选择所放弃的价值变得可见。',
    insightIndex: 2,
  },
  {
    id: 'sq3',
    type: 'single',
    text: '不确定课程是否适合当前目标时，哪种安排更稳妥？',
    options: ['做一次低成本的小实验，再根据结果判断', '承诺自己以后每天学完整门课', '因为可能不合适，不再保留任何学习笔记'],
    answer: 0,
    explanation: '小实验能够带来新信息，同时保留继续、换路或暂停的选择。',
    insightIndex: 4,
  },
]
