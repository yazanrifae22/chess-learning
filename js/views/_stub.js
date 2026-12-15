// Fallback view: shown when a route's module does not exist yet (or failed to load / mount).
import { h, icon } from '../core/ui.js'

const NAMES = {
  traps: 'موسوعة الفخاخ', train: 'التدريب', analysis: 'التحليل', exam: 'اختبار شامل',
  review: 'مراجعة اليوم', games: 'مبارياتي', progress: 'تقدّمي', '': 'الرئيسية'
}

export function mount (el, params, query, info = {}) {
  const title = info.notFound ? 'الصفحة مو موجودة' : (NAMES[info.route] ?? 'هالقسم')
  el.append(h('section.stub',
    h('div.stub-ico', icon(info.notFound ? 'warn' : 'layers')),
    h('h1', title),
    h('p', info.notFound ? 'الرابط يلي فتحته مو موجود.' : info.error ? 'صار خطأ وقت فتح هالقسم. جرّب حدّث الصفحة.' : 'قيد البناء — هالقسم عم ينجهّز وبيوصل قريباً.'),
    h('div.stub-actions',
      h('a.btn.primary', { href: '#/openings' }, icon('book'), 'روح على الافتتاحيات'),
      h('a.btn', { href: '#/' }, icon('home'), 'الرئيسية'))))
  return () => {}
}
