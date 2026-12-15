// Course tab (traps): this course's entries of kind "trap", sorted by opportunity score. Shared card in _trapcard.js.
import { renderCourseKind } from './_trapcard.js'

export const renderSection = (box, course) => renderCourseKind(box, course, 'trap')
