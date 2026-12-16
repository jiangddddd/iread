export type ShelfStatus = 'want' | 'reading' | 'done'

export interface Book {
  id: string
  title: string
  author: string
  category: string
  categories: string[]
  description: string
  longDescription: string
  chapters: number
  lessons: number
  insights?: number
  readingMinutes?: number
  rating: string
  readers: string
  color: string
  accent: string
  mark: string
  tags: string[]
  new?: boolean
}

export interface Note {
  id: string
  bookId: string
  type: '原文心得' | '讲解心得' | '自由笔记' | '原文划线'
  quote?: string
  content: string
  chapter: string
  createdAt: string
  clientNoteId?: string
  serverId?: string
  version?: number
  chapterId?: string
  chapterVersionId?: string
  blockId?: string
  anchorStart?: number
  anchorEnd?: number
  syncStatus?: 'pending' | 'synced' | 'conflict'
}

export const books: Book[] = [
  {
    id: 'sunk-cost',
    title: '花了钱的课，一定要学完吗？',
    author: '我爱阅读内容组',
    category: '自我成长',
    categories: ['自我成长', '思维科学'],
    description: '花 600 元买了一门课，听到第三节就觉得不合适。下个周六，你还要继续听吗？',
    longDescription: '用五个问题，分清哪些钱已经收不回，哪些选择还在你手里。通过一次关于课程、时间和替代方案的小练习，看清继续的代价，也为下一个周六找到可以执行的选择。',
    chapters: 3,
    lessons: 0,
    insights: 5,
    readingMinutes: 3,
    rating: '—',
    readers: '验收样书',
    color: '#6d4931',
    accent: '#e6c98f',
    mark: '课',
    tags: ['V2.4 样书', '含精读', '可自测'],
    new: true,
  },
  {
    id: 'awakening',
    title: '认知觉醒',
    author: '周岭',
    category: '自我成长',
    categories: ['自我成长', '思维科学'],
    description: '开启自我改变的原动力，理解大脑、潜意识与元认知。',
    longDescription: '我们总想变得更好，却常常被困在焦虑、拖延和低效里。这本书从大脑运行规律出发，帮助你理解舒适区、专注力、行动力和深度学习之间的关系。阅读地图将带你从认识自己开始，逐步建立可以持续实践的成长方法。',
    chapters: 12,
    lessons: 6,
    rating: '8.8',
    readers: '12,640',
    color: '#173f35',
    accent: '#d6e5a8',
    mark: '觉',
    tags: ['编辑推荐', '含精读', '可闯关'],
  },
  {
    id: 'how-to-read',
    title: '如何阅读一本书',
    author: '莫提默·J. 艾德勒',
    category: '阅读方法',
    categories: ['阅读方法', '自我成长'],
    description: '从基础阅读到主题阅读，掌握主动阅读的四个层次。',
    longDescription: '阅读不只是让文字从眼前经过。通过分析阅读、检视阅读和主题阅读的方法，学会提出问题、寻找答案，并与作者展开真正的对话。',
    chapters: 16,
    lessons: 4,
    rating: '9.1',
    readers: '9,284',
    color: '#a84e35',
    accent: '#f3d8a5',
    mark: '读',
    tags: ['经典方法', '含精读'],
  },
  {
    id: 'courage',
    title: '被讨厌的勇气',
    author: '岸见一郎',
    category: '心理成长',
    categories: ['心理成长', '哲学思想'],
    description: '在对话中理解课题分离，获得自由生活的勇气。',
    longDescription: '以青年与哲人的对话为线索，重新认识人际关系、过去与未来。重要的不是世界本身，而是你赋予世界的意义。',
    chapters: 10,
    lessons: 3,
    rating: '8.6',
    readers: '18,320',
    color: '#315a70',
    accent: '#c5e0df',
    mark: '勇',
    tags: ['热门好书', '含精读'],
  },
  {
    id: 'sapiens',
    title: '人类简史',
    author: '尤瓦尔·赫拉利',
    category: '历史文明',
    categories: ['历史文明', '社会观察'],
    description: '从认知革命到科学革命，重新审视人类走过的路。',
    longDescription: '从十万年前智人的崛起，到现代社会复杂协作网络的形成，以宏观视角梳理人类历史中的关键转折。',
    chapters: 20,
    lessons: 0,
    rating: '9.0',
    readers: '22,106',
    color: '#353d4c',
    accent: '#d2c2a1',
    mark: '史',
    tags: ['视野拓展'],
    new: true,
  },
  {
    id: 'thinking',
    title: '思考，快与慢',
    author: '丹尼尔·卡尼曼',
    category: '思维科学',
    categories: ['思维科学', '心理成长'],
    description: '认识直觉与理性的两套系统，避开常见判断偏差。',
    longDescription: '我们的判断并不总如想象中理性。通过理解快思考与慢思考的不同特点，识别那些悄悄影响选择的认知偏差。',
    chapters: 18,
    lessons: 5,
    rating: '8.7',
    readers: '10,862',
    color: '#806846',
    accent: '#e9dbbd',
    mark: '思',
    tags: ['思维训练', '含精读'],
    new: true,
  },
  {
    id: 'naval',
    title: '纳瓦尔宝典',
    author: '埃里克·乔根森',
    category: '财富思维',
    categories: ['财富思维', '自我成长'],
    description: '积累财富与幸福生活，不靠运气而靠长期判断。',
    longDescription: '关于财富、判断力、杠杆与幸福的一组思考。找到自己独特的知识，用长期主义构建更自由的生活。',
    chapters: 9,
    lessons: 2,
    rating: '8.5',
    readers: '8,439',
    color: '#713f50',
    accent: '#e7c6ca',
    mark: '纳',
    tags: ['含精读'],
    new: true,
  },
]

export const categories = ['全部', '自我成长', '阅读方法', '心理成长', '思维科学', '历史文明', '财富思维']

export const chapters = [
  { id: 'c1', title: '第一章 重新认识你自己', duration: '18 分钟', unit: '认识自己' },
  { id: 'c2', title: '第二章 焦虑的根源', duration: '15 分钟', unit: '认识自己' },
  { id: 'c3', title: '第三章 耐心的力量', duration: '21 分钟', unit: '认识自己' },
  { id: 'c4', title: '第四章 专注与深度学习', duration: '24 分钟', unit: '建立方法' },
  { id: 'c5', title: '第五章 让行动自然发生', duration: '16 分钟', unit: '建立方法' },
  { id: 'c6', title: '第六章 在反馈中持续成长', duration: '20 分钟', unit: '持续实践' },
]

export const readerParagraphs = [
  '成长并不是一场与自己的战争。很多时候，我们越是急切地要求自己改变，越容易陷入短暂的兴奋和长久的自责。真正有效的起点，是先看清自己正在经历什么：注意力去了哪里，情绪为何出现，又是什么让行动一再推迟。',
  '人的大脑偏爱熟悉和省力的事情。面对一项复杂任务，它会本能地寻找即时回报，比如打开消息、浏览短视频，或者反复做一些看似忙碌却并不重要的工作。这不是意志薄弱，而是我们需要理解的运行规律。',
  '理解规律之后，改变才有落点。与其要求自己“更加自律”，不如把目标缩小到一个可以立刻开始的动作：读两页书、写下三个问题、专注十分钟。动作足够小，开始的阻力就会下降；反馈足够清晰，行动才容易继续。',
  '专注并不意味着长时间保持紧张。真正高质量的专注，是在一段明确的时间里，只做一件重要的事，并允许自己在结束后充分休息。专注与放松交替，才能形成稳定而持久的节奏。',
  '学习也不只是接收信息。合上书，尝试用自己的话解释一个概念；把它与过去的经验连接；再找一个可以应用它的真实场景。当你能够复述、连接并运用时，知识才开始从书本进入自己的生活。',
  '请记得，阅读的意义不在于走得多快，而在于你是否因此多看见了一点世界，也多理解了一点自己。每一次认真留下的问题、笔记和行动，都是成长真实发生过的证据。',
]

export const mapUnits = [
  {
    title: '第一单元 · 认识自己',
    subtitle: '理解行为背后的大脑规律',
    nodes: [
      { id: 'n1', title: '看见真实的自己', description: '认识本能、情绪与理智如何共同影响选择。', type: '阅读', ref: 'c1' },
      { id: 'n2', title: '与焦虑温和相处', description: '拆解焦虑的来源，找回对生活的掌控感。', type: '精读', ref: 'lesson' },
      { id: 'n3', title: '检验你的理解', description: '用 3 道小题梳理本单元的关键概念。', type: '闯关', ref: 'quiz' },
    ],
  },
  {
    title: '第二单元 · 建立方法',
    subtitle: '把认知转化为可重复的方法',
    nodes: [
      { id: 'n4', title: '进入深度学习', description: '建立专注、反馈与休息相互支持的循环。', type: '阅读', ref: 'c4' },
      { id: 'n5', title: '让行动更容易', description: '降低启动成本，用小步子积累真实改变。', type: '精读', ref: 'lesson' },
    ],
  },
]

export const questions = [
  {
    id: 'q1',
    type: 'single',
    text: '面对复杂任务时，哪种做法更符合本章的建议？',
    options: ['等待意志力足够强再开始', '把目标缩小为可以立刻完成的动作', '同时处理更多任务', '反复责备自己不够自律'],
    answer: 1,
    explanation: '缩小启动动作可以降低行动的阻力，让反馈更早出现，而不是把改变寄托在短暂的意志力上。',
  },
  {
    id: 'q2',
    type: 'boolean',
    text: '高质量专注意味着尽可能长时间保持紧张，中间不休息。',
    options: ['正确', '错误'],
    answer: 1,
    explanation: '专注需要与充分放松交替。明确的一段时间只做一件事，结束后休息，更容易形成持久节奏。',
  },
  {
    id: 'q3',
    type: 'single',
    text: '下列哪一项最能让知识从“看过”走向“掌握”？',
    options: ['快速浏览更多内容', '只收藏文章', '复述、连接经验并实际运用', '反复划线但不再回顾'],
    answer: 2,
    explanation: '主动复述、建立连接和真实应用，能够促进对知识的理解与迁移。',
  },
]

export const initialNotes: Note[] = [
  {
    id: 'note-1',
    bookId: 'awakening',
    type: '原文心得',
    quote: '与其要求自己“更加自律”，不如把目标缩小到一个可以立刻开始的动作。',
    content: '今晚先把阅读目标改成 10 分钟，不追求一次读完一章。',
    chapter: '第一章 重新认识你自己',
    createdAt: '今天 10:24',
  },
  {
    id: 'note-2',
    bookId: 'how-to-read',
    type: '自由笔记',
    content: '下一本书开始之前，先写下三个我想从书里回答的问题。',
    chapter: '全书笔记',
    createdAt: '12 月 7 日',
  },
]
