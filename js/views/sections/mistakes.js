// Course tab (mistakes): this course's entries of kind "mistake", sorted by opportunity score. Shared card in _trapcard.js.
import { renderCourseKind } from './_trapcard.js'

export const renderSection = (box, course) => renderCourseKind(box, course, 'mistake')
