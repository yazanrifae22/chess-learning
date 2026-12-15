// Course tab (counter): this course's entries of kind "counter", sorted by opportunity score. Shared card in _trapcard.js.
import { renderCourseKind } from './_trapcard.js'

export const renderSection = (box, course) => renderCourseKind(box, course, 'counter')
