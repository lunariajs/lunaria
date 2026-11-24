/**
 * The attributes of HTML and SVG elements, for the JSX of `@lunariajs/core/jsx-runtime`.
 *
 * A copy of `astro-jsx.d.ts` of Astro v7.4.7, without what only Astro knows of, like its
 * directives, and without style objects, as style is written as text in HTML. Text can also be
 * the result of `html`, an attribute that is not listed is taken as it is, and `unknown` stands
 * where Astro had `any`. Astro adapted it from the definitions of React and of
 * babel-plugin-react-html-attrs on DefinitelyTyped.
 *
 * Based on https://github.com/withastro/astro/blob/astro%407.4.7/packages/astro/astro-jsx.d.ts
 *
 * MIT License
 *
 * Copyright (c) 2021 Fred K. Schott
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import type { HtmlContent, RawHtml } from '../dashboard/html.ts';

export interface DOMAttributes {
	children?: HtmlContent;

	// Clipboard Events
	oncopy?: string | RawHtml | undefined | null;
	oncut?: string | RawHtml | undefined | null;
	onpaste?: string | RawHtml | undefined | null;

	// Composition Events
	oncompositionend?: string | RawHtml | undefined | null;
	oncompositionstart?: string | RawHtml | undefined | null;
	oncompositionupdate?: string | RawHtml | undefined | null;

	// Focus Events
	onfocus?: string | RawHtml | undefined | null;
	onfocusin?: string | RawHtml | undefined | null;
	onfocusout?: string | RawHtml | undefined | null;
	onblur?: string | RawHtml | undefined | null;

	// Form Events
	onchange?: string | RawHtml | undefined | null;
	oninput?: string | RawHtml | undefined | null;
	onreset?: string | RawHtml | undefined | null;
	onsubmit?: string | RawHtml | undefined | null;
	oninvalid?: string | RawHtml | undefined | null;
	onbeforeinput?: string | RawHtml | undefined | null;

	// Image Events
	onload?: string | RawHtml | undefined | null;
	onerror?: string | RawHtml | undefined | null; // also a Media Event

	// Detail Events
	ontoggle?: string | RawHtml | undefined | null;

	// Keyboard Events
	onkeydown?: string | RawHtml | undefined | null;
	onkeypress?: string | RawHtml | undefined | null;
	onkeyup?: string | RawHtml | undefined | null;

	// Media Events
	onabort?: string | RawHtml | undefined | null;
	oncanplay?: string | RawHtml | undefined | null;
	oncanplaythrough?: string | RawHtml | undefined | null;
	oncuechange?: string | RawHtml | undefined | null;
	ondurationchange?: string | RawHtml | undefined | null;
	onemptied?: string | RawHtml | undefined | null;
	onencrypted?: string | RawHtml | undefined | null;
	onended?: string | RawHtml | undefined | null;
	onloadeddata?: string | RawHtml | undefined | null;
	onloadedmetadata?: string | RawHtml | undefined | null;
	onloadstart?: string | RawHtml | undefined | null;
	onpause?: string | RawHtml | undefined | null;
	onplay?: string | RawHtml | undefined | null;
	onplaying?: string | RawHtml | undefined | null;
	onprogress?: string | RawHtml | undefined | null;
	onratechange?: string | RawHtml | undefined | null;
	onseeked?: string | RawHtml | undefined | null;
	onseeking?: string | RawHtml | undefined | null;
	onstalled?: string | RawHtml | undefined | null;
	onsuspend?: string | RawHtml | undefined | null;
	ontimeupdate?: string | RawHtml | undefined | null;
	onvolumechange?: string | RawHtml | undefined | null;
	onwaiting?: string | RawHtml | undefined | null;

	// MouseEvents
	onauxclick?: string | RawHtml | undefined | null;
	onclick?: string | RawHtml | undefined | null;
	oncontextmenu?: string | RawHtml | undefined | null;
	ondblclick?: string | RawHtml | undefined | null;
	ondrag?: string | RawHtml | undefined | null;
	ondragend?: string | RawHtml | undefined | null;
	ondragenter?: string | RawHtml | undefined | null;
	ondragexit?: string | RawHtml | undefined | null;
	ondragleave?: string | RawHtml | undefined | null;
	ondragover?: string | RawHtml | undefined | null;
	ondragstart?: string | RawHtml | undefined | null;
	ondrop?: string | RawHtml | undefined | null;
	onmousedown?: string | RawHtml | undefined | null;
	onmouseenter?: string | RawHtml | undefined | null;
	onmouseleave?: string | RawHtml | undefined | null;
	onmousemove?: string | RawHtml | undefined | null;
	onmouseout?: string | RawHtml | undefined | null;
	onmouseover?: string | RawHtml | undefined | null;
	onmouseup?: string | RawHtml | undefined | null;

	// Selection Events
	onselect?: string | RawHtml | undefined | null;
	onselectionchange?: string | RawHtml | undefined | null;
	onselectstart?: string | RawHtml | undefined | null;

	// Touch Events
	ontouchcancel?: string | RawHtml | undefined | null;
	ontouchend?: string | RawHtml | undefined | null;
	ontouchmove?: string | RawHtml | undefined | null;
	ontouchstart?: string | RawHtml | undefined | null;

	// Pointer Events
	ongotpointercapture?: string | RawHtml | undefined | null;
	onpointercancel?: string | RawHtml | undefined | null;
	onpointerdown?: string | RawHtml | undefined | null;
	onpointerenter?: string | RawHtml | undefined | null;
	onpointerleave?: string | RawHtml | undefined | null;
	onpointermove?: string | RawHtml | undefined | null;
	onpointerout?: string | RawHtml | undefined | null;
	onpointerover?: string | RawHtml | undefined | null;
	onpointerup?: string | RawHtml | undefined | null;
	onlostpointercapture?: string | RawHtml | undefined | null;

	// UI Events
	onscroll?: string | RawHtml | undefined | null;
	onresize?: string | RawHtml | undefined | null;

	// Wheel Events
	onwheel?: string | RawHtml | undefined | null;

	// Animation Events
	onanimationstart?: string | RawHtml | undefined | null;
	onanimationend?: string | RawHtml | undefined | null;
	onanimationiteration?: string | RawHtml | undefined | null;

	// Transition Events
	ontransitionstart?: string | RawHtml | undefined | null;
	ontransitionrun?: string | RawHtml | undefined | null;
	ontransitionend?: string | RawHtml | undefined | null;
	ontransitioncancel?: string | RawHtml | undefined | null;

	// Message Events
	onmessage?: string | RawHtml | undefined | null;
	onmessageerror?: string | RawHtml | undefined | null;

	// Global Events
	oncancel?: string | RawHtml | undefined | null;
	onclose?: string | RawHtml | undefined | null;
	onfullscreenchange?: string | RawHtml | undefined | null;
	onfullscreenerror?: string | RawHtml | undefined | null;
}

// All the WAI-ARIA 1.2 attributes from https://www.w3.org/TR/wai-aria-1.2/#state_prop_def
export interface AriaAttributes {
	/** Identifies the currently active element when DOM focus is on a composite widget, combobox, textbox, group, or application. */
	'aria-activedescendant'?: string | RawHtml | undefined | null;
	/** Indicates whether assistive technologies will present all, or only parts of, the changed region based on the change notifications defined by the aria-relevant attribute. */
	'aria-atomic'?: boolean | 'false' | 'true' | undefined | null;
	/**
	 * Indicates whether inputting text could trigger display of one or more predictions of the user's intended value for a combobox, searchbox, or textbox and specifies
	 * how predictions would be presented if they were made.
	 */
	'aria-autocomplete'?: 'none' | 'inline' | 'list' | 'both' | undefined | null;
	/** Indicates an element is being modified and that assistive technologies MAY want to wait until the modifications are complete before exposing them to the user. */
	'aria-busy'?: boolean | 'false' | 'true' | undefined | null;
	/**
	 * Indicates the current "checked" state of checkboxes, radio buttons, and other widgets.
	 * @see aria-pressed @see aria-selected.
	 */
	'aria-checked'?: boolean | 'false' | 'mixed' | 'true' | undefined | null;
	/**
	 * Defines the total number of columns in a table, grid, or treegrid.
	 * @see aria-colindex.
	 */
	'aria-colcount'?: number | string | RawHtml | undefined | null;
	/**
	 * Defines an element's column index or position with respect to the total number of columns within a table, grid, or treegrid.
	 * @see aria-colcount @see aria-colspan.
	 */
	'aria-colindex'?: number | string | RawHtml | undefined | null;
	/**
	 * Defines the number of columns spanned by a cell or gridcell within a table, grid, or treegrid.
	 * @see aria-colindex @see aria-rowspan.
	 */
	'aria-colspan'?: number | string | RawHtml | undefined | null;
	/**
	 * Identifies the element (or elements) whose contents or presence are controlled by the current element.
	 * @see aria-owns.
	 */
	'aria-controls'?: string | RawHtml | undefined | null;
	/** Indicates the element that represents the current item within a container or set of related elements. */
	'aria-current'?:
		| boolean
		| 'false'
		| 'true'
		| 'page'
		| 'step'
		| 'location'
		| 'date'
		| 'time'
		| undefined
		| null;
	/**
	 * Identifies the element (or elements) that describes the object.
	 * @see aria-labelledby
	 */
	'aria-describedby'?: string | RawHtml | undefined | null;
	/**
	 * Identifies the element that provides a detailed, extended description for the object.
	 * @see aria-describedby.
	 */
	'aria-details'?: string | RawHtml | undefined | null;
	/**
	 * Indicates that the element is perceivable but disabled, so it is not editable or otherwise operable.
	 * @see aria-hidden @see aria-readonly.
	 */
	'aria-disabled'?: boolean | 'false' | 'true' | undefined | null;
	/**
	 * Indicates what functions can be performed when a dragged object is released on the drop target.
	 * @deprecated in ARIA 1.1
	 */
	'aria-dropeffect'?: 'none' | 'copy' | 'execute' | 'link' | 'move' | 'popup' | undefined | null;
	/**
	 * Identifies the element that provides an error message for an object.
	 * @see aria-invalid @see aria-describedby.
	 */
	'aria-errormessage'?: string | RawHtml | undefined | null;
	/** Indicates whether a grouping element owned or controlled by this element is expanded or collapsed. */
	'aria-expanded'?: boolean | 'false' | 'true' | undefined | null;
	/**
	 * Identifies the next element (or elements) in an alternate reading order of content which, at the user's discretion,
	 * allows assistive technology to override the general default of reading in document source order.
	 */
	'aria-flowto'?: string | RawHtml | undefined | null;
	/**
	 * Indicates an element's "grabbed" state in a drag-and-drop operation.
	 * @deprecated in ARIA 1.1
	 */
	'aria-grabbed'?: boolean | 'false' | 'true' | undefined | null;
	/** Indicates the availability and type of interactive popup element, such as menu or dialog, that can be triggered by an element. */
	'aria-haspopup'?:
		| boolean
		| 'false'
		| 'true'
		| 'menu'
		| 'listbox'
		| 'tree'
		| 'grid'
		| 'dialog'
		| undefined
		| null;
	/**
	 * Indicates whether the element is exposed to an accessibility API.
	 * @see aria-disabled.
	 */
	'aria-hidden'?: boolean | 'false' | 'true' | undefined | null;
	/**
	 * Indicates the entered value does not conform to the format expected by the application.
	 * @see aria-errormessage.
	 */
	'aria-invalid'?: boolean | 'false' | 'true' | 'grammar' | 'spelling' | undefined | null;
	/** Indicates keyboard shortcuts that an author has implemented to activate or give focus to an element. */
	'aria-keyshortcuts'?: string | RawHtml | undefined | null;
	/**
	 * Defines a string value that labels the current element.
	 * @see aria-labelledby.
	 */
	'aria-label'?: string | RawHtml | undefined | null;
	/**
	 * Identifies the element (or elements) that labels the current element.
	 * @see aria-describedby.
	 */
	'aria-labelledby'?: string | RawHtml | undefined | null;
	/** Defines the hierarchical level of an element within a structure. */
	'aria-level'?: number | string | RawHtml | undefined | null;
	/** Indicates that an element will be updated, and describes the types of updates the user agents, assistive technologies, and user can expect from the live region. */
	'aria-live'?: 'off' | 'assertive' | 'polite' | undefined | null;
	/** Indicates whether an element is modal when displayed. */
	'aria-modal'?: boolean | 'false' | 'true' | undefined | null;
	/** Indicates whether a text box accepts multiple lines of input or only a single line. */
	'aria-multiline'?: boolean | 'false' | 'true' | undefined | null;
	/** Indicates that the user may select more than one item from the current selectable descendants. */
	'aria-multiselectable'?: boolean | 'false' | 'true' | undefined | null;
	/** Indicates whether the element's orientation is horizontal, vertical, or unknown/ambiguous. */
	'aria-orientation'?: 'horizontal' | 'vertical' | undefined | null;
	/**
	 * Identifies an element (or elements) in order to define a visual, functional, or contextual parent/child relationship
	 * between DOM elements where the DOM hierarchy cannot be used to represent the relationship.
	 * @see aria-controls.
	 */
	'aria-owns'?: string | RawHtml | undefined | null;
	/**
	 * Defines a short hint (a word or short phrase) intended to aid the user with data entry when the control has no value.
	 * A hint could be a sample value or a brief description of the expected format.
	 */
	'aria-placeholder'?: string | RawHtml | undefined | null;
	/**
	 * Defines an element's number or position in the current set of listitems or treeitems. Not required if all elements in the set are present in the DOM.
	 * @see aria-setsize.
	 */
	'aria-posinset'?: number | string | RawHtml | undefined | null;
	/**
	 * Indicates the current "pressed" state of toggle buttons.
	 * @see aria-checked @see aria-selected.
	 */
	'aria-pressed'?: boolean | 'false' | 'mixed' | 'true' | undefined | null;
	/**
	 * Indicates that the element is not editable, but is otherwise operable.
	 * @see aria-disabled.
	 */
	'aria-readonly'?: boolean | 'false' | 'true' | undefined | null;
	/**
	 * Indicates what notifications the user agent will trigger when the accessibility tree within a live region is modified.
	 * @see aria-atomic.
	 */
	'aria-relevant'?:
		| 'additions'
		| 'additions removals'
		| 'additions text'
		| 'all'
		| 'removals'
		| 'removals additions'
		| 'removals text'
		| 'text'
		| 'text additions'
		| 'text removals'
		| undefined
		| null;
	/** Indicates that user input is required on the element before a form may be submitted. */
	'aria-required'?: boolean | 'false' | 'true' | undefined | null;
	/** Defines a human-readable, author-localized description for the role of an element. */
	'aria-roledescription'?: string | RawHtml | undefined | null;
	/**
	 * Defines the total number of rows in a table, grid, or treegrid.
	 * @see aria-rowindex.
	 */
	'aria-rowcount'?: number | string | RawHtml | undefined | null;
	/**
	 * Defines an element's row index or position with respect to the total number of rows within a table, grid, or treegrid.
	 * @see aria-rowcount @see aria-rowspan.
	 */
	'aria-rowindex'?: number | string | RawHtml | undefined | null;
	/**
	 * Defines the number of rows spanned by a cell or gridcell within a table, grid, or treegrid.
	 * @see aria-rowindex @see aria-colspan.
	 */
	'aria-rowspan'?: number | string | RawHtml | undefined | null;
	/**
	 * Indicates the current "selected" state of various widgets.
	 * @see aria-checked @see aria-pressed.
	 */
	'aria-selected'?: boolean | 'false' | 'true' | undefined | null;
	/**
	 * Defines the number of items in the current set of listitems or treeitems. Not required if all elements in the set are present in the DOM.
	 * @see aria-posinset.
	 */
	'aria-setsize'?: number | string | RawHtml | undefined | null;
	/** Indicates if items in a table or grid are sorted in ascending or descending order. */
	'aria-sort'?: 'none' | 'ascending' | 'descending' | 'other' | undefined | null;
	/** Defines the maximum allowed value for a range widget. */
	'aria-valuemax'?: number | string | RawHtml | undefined | null;
	/** Defines the minimum allowed value for a range widget. */
	'aria-valuemin'?: number | string | RawHtml | undefined | null;
	/**
	 * Defines the current value for a range widget.
	 * @see aria-valuetext.
	 */
	'aria-valuenow'?: number | string | RawHtml | undefined | null;
	/** Defines the human readable text alternative of aria-valuenow for a range widget. */
	'aria-valuetext'?: string | RawHtml | undefined | null;
}

// All the WAI-ARIA 1.2 role attribute values from https://www.w3.org/TR/wai-aria-1.2/#role_definitions
export type AriaRole =
	| 'alert'
	| 'alertdialog'
	| 'application'
	| 'article'
	| 'banner'
	| 'blockquote'
	| 'button'
	| 'caption'
	| 'cell'
	| 'checkbox'
	| 'code'
	| 'columnheader'
	| 'combobox'
	| 'command'
	| 'complementary'
	| 'composite'
	| 'contentinfo'
	| 'definition'
	| 'deletion'
	| 'dialog'
	| 'directory'
	| 'document'
	| 'emphasis'
	| 'feed'
	| 'figure'
	| 'form'
	| 'generic'
	| 'grid'
	| 'gridcell'
	| 'group'
	| 'heading'
	| 'img'
	| 'input'
	| 'insertion'
	| 'landmark'
	| 'link'
	| 'list'
	| 'listbox'
	| 'listitem'
	| 'log'
	| 'main'
	| 'marquee'
	| 'math'
	| 'meter'
	| 'menu'
	| 'menubar'
	| 'menuitem'
	| 'menuitemcheckbox'
	| 'menuitemradio'
	| 'navigation'
	| 'none'
	| 'note'
	| 'option'
	| 'paragraph'
	| 'presentation'
	| 'progressbar'
	| 'radio'
	| 'radiogroup'
	| 'range'
	| 'region'
	| 'roletype'
	| 'row'
	| 'rowgroup'
	| 'rowheader'
	| 'scrollbar'
	| 'search'
	| 'searchbox'
	| 'section'
	| 'sectionhead'
	| 'select'
	| 'separator'
	| 'slider'
	| 'spinbutton'
	| 'status'
	| 'strong'
	| 'structure'
	| 'subscript'
	| 'superscript'
	| 'switch'
	| 'tab'
	| 'table'
	| 'tablist'
	| 'tabpanel'
	| 'term'
	| 'textbox'
	| 'time'
	| 'timer'
	| 'toolbar'
	| 'tooltip'
	| 'tree'
	| 'treegrid'
	| 'treeitem'
	| 'widget'
	| 'window';

export interface HTMLAttributes extends AriaAttributes, DOMAttributes {
	/** An attribute that is not listed here, which is written as it is. */
	[attribute: string]: unknown;
	// Standard HTML Attributes
	accesskey?: string | RawHtml | undefined | null;
	autocapitalize?: string | RawHtml | undefined | null;
	autofocus?: boolean | string | RawHtml | undefined | null;
	class?: string | RawHtml | undefined | null;
	contenteditable?: 'true' | 'false' | boolean | 'inherit' | string | RawHtml | undefined | null;
	dir?: string | RawHtml | undefined | null;
	draggable?: 'true' | 'false' | boolean | undefined | null;
	enterkeyhint?:
		| 'enter'
		| 'done'
		| 'go'
		| 'next'
		| 'previous'
		| 'search'
		| 'send'
		| undefined
		| null;
	exportparts?: string | RawHtml | undefined | null;
	hidden?: boolean | string | RawHtml | undefined | null;
	id?: string | RawHtml | undefined | null;
	inert?: boolean | string | RawHtml | undefined | null;
	inputmode?:
		| 'none'
		| 'text'
		| 'tel'
		| 'url'
		| 'email'
		| 'numeric'
		| 'decimal'
		| 'search'
		| undefined
		| null;
	is?: string | RawHtml | undefined | null;

	// Microdata API
	itemid?: string | RawHtml | undefined | null;
	itemprop?: string | RawHtml | undefined | null;
	itemref?: string | RawHtml | undefined | null;
	itemscope?: boolean | string | RawHtml | undefined | null;
	itemtype?: string | RawHtml | undefined | null;

	lang?: string | RawHtml | undefined | null;
	part?: string | RawHtml | undefined | null;
	popover?: boolean | string | RawHtml | undefined | null;
	slot?: string | RawHtml | undefined | null;
	spellcheck?: 'true' | 'false' | boolean | undefined | null;
	style?: string | RawHtml | undefined | null;
	tabindex?: number | string | RawHtml | undefined | null;
	title?: string | RawHtml | undefined | null;
	translate?: 'yes' | 'no' | '' | undefined | null;

	// <command>, <menuitem>
	radiogroup?: string | RawHtml | undefined | null;

	// WAI-ARIA
	role?: AriaRole | undefined | null;

	// RDFa Attributes
	about?: string | RawHtml | undefined | null;
	datatype?: string | RawHtml | undefined | null;
	inlist?: unknown;
	prefix?: string | RawHtml | undefined | null;
	property?: string | RawHtml | undefined | null;
	resource?: string | RawHtml | undefined | null;
	typeof?: string | RawHtml | undefined | null;
	vocab?: string | RawHtml | undefined | null;

	// Non-standard Attributes
	contextmenu?: string | RawHtml | undefined | null; // Obsolete
	autosave?: string | RawHtml | undefined | null; // Apple exclusive
	color?: string | RawHtml | undefined | null;
	results?: number | string | RawHtml | undefined | null;
	security?: string | RawHtml | undefined | null;
	unselectable?: 'on' | 'off' | undefined | null; // Internet Explorer

	// Allow data- attribute
	[key: `data-${string}`]: unknown;
}

export type HTMLAttributeReferrerPolicy =
	| ''
	| 'no-referrer'
	| 'no-referrer-when-downgrade'
	| 'origin'
	| 'origin-when-cross-origin'
	| 'same-origin'
	| 'strict-origin'
	| 'strict-origin-when-cross-origin'
	| 'unsafe-url';

export type HTMLAttributeAnchorTarget = '_self' | '_blank' | '_parent' | '_top' | (string & {});

export interface AnchorHTMLAttributes extends HTMLAttributes {
	download?: string | RawHtml | boolean | undefined | null;
	href?: string | RawHtml | URL | undefined | null;
	hreflang?: string | RawHtml | undefined | null;
	media?: string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
	ping?: string | RawHtml | undefined | null;
	rel?: string | RawHtml | undefined | null;
	target?: HTMLAttributeAnchorTarget | undefined | null;
	type?: string | RawHtml | undefined | null;
	referrerpolicy?: HTMLAttributeReferrerPolicy | undefined | null;
}

export interface AudioHTMLAttributes extends MediaHTMLAttributes {}

export interface AreaHTMLAttributes extends HTMLAttributes {
	alt?: string | RawHtml | undefined | null;
	coords?: string | RawHtml | undefined | null;
	download?: unknown;
	href?: string | RawHtml | undefined | null;
	hreflang?: string | RawHtml | undefined | null;
	media?: string | RawHtml | undefined | null;
	referrerpolicy?: HTMLAttributeReferrerPolicy | undefined | null;
	rel?: string | RawHtml | undefined | null;
	shape?: string | RawHtml | undefined | null;
	target?: string | RawHtml | undefined | null;
}

export interface BaseHTMLAttributes extends HTMLAttributes {
	href?: string | RawHtml | undefined | null;
	target?: string | RawHtml | undefined | null;
}

export interface BlockquoteHTMLAttributes extends HTMLAttributes {
	cite?: string | RawHtml | undefined | null;
}

export interface ButtonHTMLAttributes extends HTMLAttributes {
	autocomplete?: string | RawHtml | undefined | null;
	disabled?: boolean | string | RawHtml | undefined | null;
	form?: string | RawHtml | undefined | null;
	formaction?: string | RawHtml | undefined | null;
	formenctype?: string | RawHtml | undefined | null;
	formmethod?: string | RawHtml | undefined | null;
	formnovalidate?: boolean | string | RawHtml | undefined | null;
	formtarget?: string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
	type?: 'submit' | 'reset' | 'button' | undefined | null;
	value?: string | RawHtml | number | undefined | null;
	popovertarget?: string | RawHtml | undefined | null;
	popovertargetaction?: 'hide' | 'show' | 'toggle' | undefined | null;
	command?:
		| 'show-modal'
		| 'close'
		| 'request-close'
		| 'show-popover'
		| 'hide-popover'
		| 'toggle-popover'
		| (string & {})
		| undefined
		| null;
	commandfor?: string | RawHtml | undefined | null;
}

export interface CanvasHTMLAttributes extends HTMLAttributes {
	height?: number | string | RawHtml | undefined | null;
	width?: number | string | RawHtml | undefined | null;
}

export interface ColHTMLAttributes extends HTMLAttributes {
	span?: number | string | RawHtml | undefined | null;
	width?: number | string | RawHtml | undefined | null;
}

export interface ColgroupHTMLAttributes extends HTMLAttributes {
	span?: number | string | RawHtml | undefined | null;
}

export interface DataHTMLAttributes extends HTMLAttributes {
	value?: string | RawHtml | number | undefined | null;
}

export interface DetailsHTMLAttributes extends HTMLAttributes {
	open?: boolean | string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
}

export interface DelHTMLAttributes extends HTMLAttributes {
	cite?: string | RawHtml | undefined | null;
	datetime?: string | RawHtml | undefined | null;
}

export interface DialogHTMLAttributes extends HTMLAttributes {
	open?: boolean | string | RawHtml | undefined | null;
	closedby?: 'none' | 'closerequest' | 'any' | undefined | null;
}

export interface EmbedHTMLAttributes extends HTMLAttributes {
	height?: number | string | RawHtml | undefined | null;
	src?: string | RawHtml | undefined | null;
	type?: string | RawHtml | undefined | null;
	width?: number | string | RawHtml | undefined | null;
}

export interface FieldsetHTMLAttributes extends HTMLAttributes {
	disabled?: boolean | string | RawHtml | undefined | null;
	form?: string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
}

export interface FormHTMLAttributes extends HTMLAttributes {
	'accept-charset'?: string | RawHtml | undefined | null;
	action?: string | RawHtml | undefined | null;
	autocomplete?: string | RawHtml | undefined | null;
	autocorrect?: string | RawHtml | undefined | null;
	enctype?: string | RawHtml | undefined | null;
	method?: string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
	novalidate?: boolean | string | RawHtml | undefined | null;
	target?: string | RawHtml | undefined | null;
}

export interface HtmlHTMLAttributes extends HTMLAttributes {
	manifest?: string | RawHtml | undefined | null;
}

export interface IframeHTMLAttributes extends HTMLAttributes {
	allow?: string | RawHtml | undefined | null;
	allowfullscreen?: boolean | string | RawHtml | undefined | null;
	allowtransparency?: boolean | string | RawHtml | undefined | null;
	fetchpriority?: 'auto' | 'high' | 'low' | undefined | null;
	/** @deprecated */
	frameborder?: number | string | RawHtml | undefined | null;
	height?: number | string | RawHtml | undefined | null;
	loading?: 'eager' | 'lazy' | undefined | null;
	/** @deprecated */
	marginheight?: number | string | RawHtml | undefined | null;
	/** @deprecated */
	marginwidth?: number | string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
	referrerpolicy?: HTMLAttributeReferrerPolicy | undefined | null;
	sandbox?: string | RawHtml | undefined | null;
	/** @deprecated */
	scrolling?: string | RawHtml | undefined | null;
	seamless?: boolean | string | RawHtml | undefined | null;
	src?: string | RawHtml | undefined | null;
	srcdoc?: string | RawHtml | undefined | null;
	width?: number | string | RawHtml | undefined | null;
}

export interface ImgHTMLAttributes extends HTMLAttributes {
	alt?: string | RawHtml | undefined | null;
	crossorigin?: 'anonymous' | 'use-credentials' | '' | undefined | null;
	decoding?: 'async' | 'auto' | 'sync' | undefined | null;
	fetchpriority?: 'auto' | 'high' | 'low' | undefined | null;
	height?: number | string | RawHtml | undefined | null;
	loading?: 'eager' | 'lazy' | undefined | null;
	referrerpolicy?: HTMLAttributeReferrerPolicy | undefined | null;
	sizes?: string | RawHtml | undefined | null;
	src?: string | RawHtml | undefined | null;
	srcset?: string | RawHtml | undefined | null;
	usemap?: string | RawHtml | undefined | null;
	width?: number | string | RawHtml | undefined | null;
}

export interface InsHTMLAttributes extends HTMLAttributes {
	cite?: string | RawHtml | undefined | null;
	datetime?: string | RawHtml | undefined | null;
}

export type HTMLInputTypeAttribute =
	| 'button'
	| 'checkbox'
	| 'color'
	| 'date'
	| 'datetime-local'
	| 'email'
	| 'file'
	| 'hidden'
	| 'image'
	| 'month'
	| 'number'
	| 'password'
	| 'radio'
	| 'range'
	| 'reset'
	| 'search'
	| 'submit'
	| 'tel'
	| 'text'
	| 'time'
	| 'url'
	| 'week';

export interface InputHTMLAttributes extends HTMLAttributes {
	accept?: string | RawHtml | undefined | null;
	alt?: string | RawHtml | undefined | null;
	autocomplete?: string | RawHtml | undefined | null;
	autocorrect?: string | RawHtml | undefined | null;
	capture?: boolean | string | RawHtml | undefined | null;
	checked?: boolean | string | RawHtml | undefined | null;
	crossorigin?: string | RawHtml | undefined | null;
	dirname?: string | RawHtml | undefined | null;
	disabled?: boolean | string | RawHtml | undefined | null;
	form?: string | RawHtml | undefined | null;
	formaction?: string | RawHtml | undefined | null;
	formenctype?: string | RawHtml | undefined | null;
	formmethod?: string | RawHtml | undefined | null;
	formnovalidate?: boolean | string | RawHtml | undefined | null;
	formtarget?: string | RawHtml | undefined | null;
	height?: number | string | RawHtml | undefined | null;
	list?: string | RawHtml | undefined | null;
	max?: number | string | RawHtml | undefined | null;
	maxlength?: number | string | RawHtml | undefined | null;
	min?: number | string | RawHtml | undefined | null;
	minlength?: number | string | RawHtml | undefined | null;
	multiple?: boolean | string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
	pattern?: string | RawHtml | undefined | null;
	placeholder?: string | RawHtml | undefined | null;
	readonly?: boolean | string | RawHtml | undefined | null;
	required?: boolean | string | RawHtml | undefined | null;
	size?: number | string | RawHtml | undefined | null;
	src?: string | RawHtml | undefined | null;
	step?: number | string | RawHtml | undefined | null;
	type?: HTMLInputTypeAttribute | undefined | null;
	value?: string | RawHtml | number | undefined | null;
	width?: number | string | RawHtml | undefined | null;
	popovertarget?: string | RawHtml | undefined | null;
	popovertargetaction?: 'hide' | 'show' | 'toggle' | undefined | null;
}

export interface KeygenHTMLAttributes extends HTMLAttributes {
	challenge?: string | RawHtml | undefined | null;
	disabled?: boolean | string | RawHtml | undefined | null;
	form?: string | RawHtml | undefined | null;
	keytype?: string | RawHtml | undefined | null;
	keyparams?: string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
}

export interface LabelHTMLAttributes extends HTMLAttributes {
	form?: string | RawHtml | undefined | null;
	for?: string | RawHtml | undefined | null;
}

export interface LiHTMLAttributes extends HTMLAttributes {
	value?: string | RawHtml | number | undefined | null;
}

export interface LinkHTMLAttributes extends HTMLAttributes {
	as?: string | RawHtml | undefined | null;
	blocking?: 'render' | undefined | null;
	crossorigin?: boolean | string | RawHtml | undefined | null;
	disabled?: boolean | undefined | null;
	fetchpriority?: 'auto' | 'high' | 'low' | undefined | null;
	href?: string | RawHtml | URL | undefined | null;
	hreflang?: string | RawHtml | undefined | null;
	integrity?: string | RawHtml | undefined | null;
	media?: string | RawHtml | undefined | null;
	imagesrcset?: string | RawHtml | undefined | null;
	imagesizes?: string | RawHtml | undefined | null;
	referrerpolicy?: HTMLAttributeReferrerPolicy | undefined | null;
	rel?: string | RawHtml | undefined | null;
	sizes?: string | RawHtml | undefined | null;
	type?: string | RawHtml | undefined | null;
	charset?: string | RawHtml | undefined | null;
}

export interface MapHTMLAttributes extends HTMLAttributes {
	name?: string | RawHtml | undefined | null;
}

export interface MenuHTMLAttributes extends HTMLAttributes {
	type?: string | RawHtml | undefined | null;
}

export interface MediaHTMLAttributes extends HTMLAttributes {
	autoplay?: boolean | string | RawHtml | undefined | null;
	controls?: boolean | string | RawHtml | undefined | null;
	controlslist?: string | RawHtml | undefined | null;
	crossorigin?: string | RawHtml | undefined | null;
	loop?: boolean | string | RawHtml | undefined | null;
	mediagroup?: string | RawHtml | undefined | null;
	muted?: boolean | string | RawHtml | undefined | null;
	playsinline?: boolean | string | RawHtml | undefined | null;
	preload?: string | RawHtml | undefined | null;
	src?: string | RawHtml | undefined | null;
	// https://www.w3.org/TR/remote-playback/#the-disableremoteplayback-attribute
	disableRemotePlayback?: boolean | string | RawHtml | undefined | null;
}

export interface MetaHTMLAttributes extends HTMLAttributes {
	charset?: string | RawHtml | undefined | null;
	content?: string | RawHtml | URL | undefined | null;
	'http-equiv'?: string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
	media?: string | RawHtml | undefined | null;
}

export interface MeterHTMLAttributes extends HTMLAttributes {
	form?: string | RawHtml | undefined | null;
	high?: number | string | RawHtml | undefined | null;
	low?: number | string | RawHtml | undefined | null;
	max?: number | string | RawHtml | undefined | null;
	min?: number | string | RawHtml | undefined | null;
	optimum?: number | string | RawHtml | undefined | null;
	value?: string | RawHtml | number | undefined | null;
}

export interface QuoteHTMLAttributes extends HTMLAttributes {
	cite?: string | RawHtml | undefined | null;
}

export interface ObjectHTMLAttributes extends HTMLAttributes {
	classid?: string | RawHtml | undefined | null;
	data?: string | RawHtml | undefined | null;
	form?: string | RawHtml | undefined | null;
	height?: number | string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
	type?: string | RawHtml | undefined | null;
	usemap?: string | RawHtml | undefined | null;
	width?: number | string | RawHtml | undefined | null;
	wmode?: string | RawHtml | undefined | null;
}

export interface OlHTMLAttributes extends HTMLAttributes {
	reversed?: boolean | string | RawHtml | undefined | null;
	start?: number | string | RawHtml | undefined | null;
	type?: '1' | 'a' | 'A' | 'i' | 'I' | undefined | null;
}

export interface OptgroupHTMLAttributes extends HTMLAttributes {
	disabled?: boolean | string | RawHtml | undefined | null;
	label?: string | RawHtml | undefined | null;
}

export interface OptionHTMLAttributes extends HTMLAttributes {
	disabled?: boolean | string | RawHtml | undefined | null;
	label?: string | RawHtml | undefined | null;
	selected?: boolean | string | RawHtml | undefined | null;
	value?: string | RawHtml | number | undefined | null;
}

export interface OutputHTMLAttributes extends HTMLAttributes {
	form?: string | RawHtml | undefined | null;
	for?: string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
}

export interface ParamHTMLAttributes extends HTMLAttributes {
	name?: string | RawHtml | undefined | null;
	value?: string | RawHtml | number | undefined | null;
}

export interface ProgressHTMLAttributes extends HTMLAttributes {
	max?: number | string | RawHtml | undefined | null;
	value?: string | RawHtml | number | undefined | null;
}

export interface SlotHTMLAttributes extends HTMLAttributes {
	name?: string | RawHtml | undefined | null;
}

export interface ScriptHTMLAttributes extends HTMLAttributes {
	async?: boolean | string | RawHtml | undefined | null;
	charset?: string | RawHtml | undefined | null;
	crossorigin?: string | RawHtml | undefined | null;
	defer?: boolean | string | RawHtml | undefined | null;
	fetchpriority?: 'auto' | 'high' | 'low' | undefined | null;
	referrerpolicy?: HTMLAttributeReferrerPolicy | undefined | null;
	integrity?: string | RawHtml | undefined | null;
	nomodule?: boolean | string | RawHtml | undefined | null;
	nonce?: string | RawHtml | undefined | null;
	src?: string | RawHtml | undefined | null;
	type?: string | RawHtml | undefined | null;
}

export interface SelectHTMLAttributes extends HTMLAttributes {
	autocomplete?: string | RawHtml | undefined | null;
	autocorrect?: string | RawHtml | undefined | null;
	disabled?: boolean | string | RawHtml | undefined | null;
	form?: string | RawHtml | undefined | null;
	multiple?: boolean | string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
	required?: boolean | string | RawHtml | undefined | null;
	size?: number | string | RawHtml | undefined | null;
	value?: string | RawHtml | number | undefined | null;
}

export interface SourceHTMLAttributes extends HTMLAttributes {
	height?: number | string | RawHtml | undefined | null;
	media?: string | RawHtml | undefined | null;
	sizes?: string | RawHtml | undefined | null;
	src?: string | RawHtml | undefined | null;
	srcset?: string | RawHtml | undefined | null;
	type?: string | RawHtml | undefined | null;
	width?: number | string | RawHtml | undefined | null;
}

export interface StyleHTMLAttributes extends HTMLAttributes {
	media?: string | RawHtml | undefined | null;
	nonce?: string | RawHtml | undefined | null;
	scoped?: boolean | string | RawHtml | undefined | null;
	type?: string | RawHtml | undefined | null;
}

export interface TableHTMLAttributes extends HTMLAttributes {
	align?: 'left' | 'center' | 'right' | undefined | null;
	bgcolor?: string | RawHtml | undefined | null;
	border?: string | RawHtml | number | undefined | null;
	cellpadding?: number | string | RawHtml | undefined | null;
	cellspacing?: number | string | RawHtml | undefined | null;
	frame?: boolean | 'false' | 'true' | undefined | null;
	rules?: 'none' | 'groups' | 'rows' | 'columns' | 'all' | undefined | null;
	summary?: string | RawHtml | undefined | null;
	width?: number | string | RawHtml | undefined | null;
}

export interface TextareaHTMLAttributes extends HTMLAttributes {
	autocomplete?: string | RawHtml | undefined | null;
	autocorrect?: string | RawHtml | undefined | null;
	cols?: number | string | RawHtml | undefined | null;
	dirname?: string | RawHtml | undefined | null;
	disabled?: boolean | string | RawHtml | undefined | null;
	form?: string | RawHtml | undefined | null;
	maxlength?: number | string | RawHtml | undefined | null;
	minlength?: number | string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
	placeholder?: string | RawHtml | undefined | null;
	readonly?: boolean | string | RawHtml | undefined | null;
	required?: boolean | string | RawHtml | undefined | null;
	rows?: number | string | RawHtml | undefined | null;
	value?: string | RawHtml | number | undefined | null;
	wrap?: string | RawHtml | undefined | null;
}

export interface TdHTMLAttributes extends HTMLAttributes {
	align?: 'left' | 'center' | 'right' | 'justify' | 'char' | undefined | null;
	colspan?: number | string | RawHtml | undefined | null;
	headers?: string | RawHtml | undefined | null;
	rowspan?: number | string | RawHtml | undefined | null;
	scope?: string | RawHtml | undefined | null;
	abbr?: string | RawHtml | undefined | null;
	valign?: 'top' | 'middle' | 'bottom' | 'baseline' | undefined | null;
}

export interface ThHTMLAttributes extends HTMLAttributes {
	align?: 'left' | 'center' | 'right' | 'justify' | 'char' | undefined | null;
	colspan?: number | string | RawHtml | undefined | null;
	headers?: string | RawHtml | undefined | null;
	rowspan?: number | string | RawHtml | undefined | null;
	scope?: string | RawHtml | undefined | null;
	abbr?: string | RawHtml | undefined | null;
}

export interface TimeHTMLAttributes extends HTMLAttributes {
	datetime?: string | RawHtml | undefined | null;
}

export interface TrackHTMLAttributes extends HTMLAttributes {
	default?: boolean | string | RawHtml | undefined | null;
	kind?: string | RawHtml | undefined | null;
	label?: string | RawHtml | undefined | null;
	src?: string | RawHtml | undefined | null;
	srclang?: string | RawHtml | undefined | null;
}

export interface VideoHTMLAttributes extends MediaHTMLAttributes {
	height?: number | string | RawHtml | undefined | null;
	playsinline?: boolean | string | RawHtml | undefined | null;
	poster?: string | RawHtml | undefined | null;
	width?: number | string | RawHtml | undefined | null;
	disablepictureinpicture?: boolean | string | RawHtml | undefined | null;
}

// this list is "complete" in that it contains every SVG attribute
// that React supports, but the types can be improved.
// Full list here: https://facebook.github.io/react/docs/dom-elements.html
//
// The three broad type categories are (in order of restrictiveness):
//   - "number | string"
//   - "string"
//   - union of string literals
export interface SVGAttributes extends AriaAttributes, DOMAttributes {
	/** An attribute that is not listed here, which is written as it is. */
	[attribute: string]: unknown;
	// Attributes which are also defined in HTMLAttributes
	class?: string | RawHtml | undefined | null;
	color?: string | RawHtml | undefined | null;
	height?: number | string | RawHtml | undefined | null;
	id?: string | RawHtml | undefined | null;
	lang?: string | RawHtml | undefined | null;
	max?: number | string | RawHtml | undefined | null;
	media?: string | RawHtml | undefined | null;
	method?: string | RawHtml | undefined | null;
	min?: number | string | RawHtml | undefined | null;
	name?: string | RawHtml | undefined | null;
	slot?: string | RawHtml | undefined | null;
	style?: string | RawHtml | undefined | null;
	target?: string | RawHtml | undefined | null;
	type?: string | RawHtml | undefined | null;
	width?: number | string | RawHtml | undefined | null;

	// Other HTML properties supported by SVG elements in browsers
	role?: AriaRole | undefined | null;
	tabindex?: number | string | RawHtml | undefined | null;
	crossorigin?: 'anonymous' | 'use-credentials' | '' | undefined | null;

	// SVG Specific attributes
	'accent-height'?: number | string | RawHtml | undefined | null;
	accumulate?: 'none' | 'sum' | undefined | null;
	additive?: 'replace' | 'sum' | undefined | null;
	'alignment-baseline'?:
		| 'auto'
		| 'baseline'
		| 'before-edge'
		| 'text-before-edge'
		| 'middle'
		| 'central'
		| 'after-edge'
		| 'text-after-edge'
		| 'ideographic'
		| 'alphabetic'
		| 'hanging'
		| 'mathematical'
		| 'inherit'
		| undefined
		| null;
	allowReorder?: 'no' | 'yes' | undefined | null;
	alphabetic?: number | string | RawHtml | undefined | null;
	amplitude?: number | string | RawHtml | undefined | null;
	'arabic-form'?: 'initial' | 'medial' | 'terminal' | 'isolated' | undefined | null;
	ascent?: number | string | RawHtml | undefined | null;
	attributeName?: string | RawHtml | undefined | null;
	attributeType?: string | RawHtml | undefined | null;
	autoReverse?: number | string | RawHtml | undefined | null;
	azimuth?: number | string | RawHtml | undefined | null;
	baseFrequency?: number | string | RawHtml | undefined | null;
	'baseline-shift'?: number | string | RawHtml | undefined | null;
	baseProfile?: number | string | RawHtml | undefined | null;
	bbox?: number | string | RawHtml | undefined | null;
	begin?: number | string | RawHtml | undefined | null;
	bias?: number | string | RawHtml | undefined | null;
	by?: number | string | RawHtml | undefined | null;
	calcMode?: number | string | RawHtml | undefined | null;
	'cap-height'?: number | string | RawHtml | undefined | null;
	clip?: number | string | RawHtml | undefined | null;
	'clip-path'?: string | RawHtml | undefined | null;
	clipPathUnits?: number | string | RawHtml | undefined | null;
	'clip-rule'?: number | string | RawHtml | undefined | null;
	'color-interpolation'?: number | string | RawHtml | undefined | null;
	'color-interpolation-filters'?: 'auto' | 'sRGB' | 'linearRGB' | 'inherit' | undefined | null;
	'color-profile'?: number | string | RawHtml | undefined | null;
	'color-rendering'?: number | string | RawHtml | undefined | null;
	contentScriptType?: number | string | RawHtml | undefined | null;
	contentStyleType?: number | string | RawHtml | undefined | null;
	cursor?: number | string | RawHtml | undefined | null;
	cx?: number | string | RawHtml | undefined | null;
	cy?: number | string | RawHtml | undefined | null;
	d?: string | RawHtml | undefined | null;
	decelerate?: number | string | RawHtml | undefined | null;
	descent?: number | string | RawHtml | undefined | null;
	diffuseConstant?: number | string | RawHtml | undefined | null;
	direction?: number | string | RawHtml | undefined | null;
	display?: number | string | RawHtml | undefined | null;
	divisor?: number | string | RawHtml | undefined | null;
	'dominant-baseline'?: number | string | RawHtml | undefined | null;
	dur?: number | string | RawHtml | undefined | null;
	dx?: number | string | RawHtml | undefined | null;
	dy?: number | string | RawHtml | undefined | null;
	edgeMode?: number | string | RawHtml | undefined | null;
	elevation?: number | string | RawHtml | undefined | null;
	'enable-background'?: number | string | RawHtml | undefined | null;
	end?: number | string | RawHtml | undefined | null;
	exponent?: number | string | RawHtml | undefined | null;
	externalResourcesRequired?: number | string | RawHtml | undefined | null;
	fill?: string | RawHtml | undefined | null;
	'fill-opacity'?: number | string | RawHtml | undefined | null;
	'fill-rule'?: 'nonzero' | 'evenodd' | 'inherit' | undefined | null;
	filter?: string | RawHtml | undefined | null;
	filterRes?: number | string | RawHtml | undefined | null;
	filterUnits?: number | string | RawHtml | undefined | null;
	'flood-color'?: number | string | RawHtml | undefined | null;
	'flood-opacity'?: number | string | RawHtml | undefined | null;
	focusable?: number | string | RawHtml | undefined | null;
	'font-family'?: string | RawHtml | undefined | null;
	'font-size'?: number | string | RawHtml | undefined | null;
	'font-size-adjust'?: number | string | RawHtml | undefined | null;
	'font-stretch'?: number | string | RawHtml | undefined | null;
	'font-style'?: number | string | RawHtml | undefined | null;
	'font-variant'?: number | string | RawHtml | undefined | null;
	'font-weight'?: number | string | RawHtml | undefined | null;
	format?: number | string | RawHtml | undefined | null;
	from?: number | string | RawHtml | undefined | null;
	fx?: number | string | RawHtml | undefined | null;
	fy?: number | string | RawHtml | undefined | null;
	g1?: number | string | RawHtml | undefined | null;
	g2?: number | string | RawHtml | undefined | null;
	'glyph-name'?: number | string | RawHtml | undefined | null;
	'glyph-orientation-horizontal'?: number | string | RawHtml | undefined | null;
	'glyph-orientation-vertical'?: number | string | RawHtml | undefined | null;
	glyphRef?: number | string | RawHtml | undefined | null;
	gradientTransform?: string | RawHtml | undefined | null;
	gradientUnits?: string | RawHtml | undefined | null;
	hanging?: number | string | RawHtml | undefined | null;
	href?: string | RawHtml | undefined | null;
	'horiz-adv-x'?: number | string | RawHtml | undefined | null;
	'horiz-origin-x'?: number | string | RawHtml | undefined | null;
	ideographic?: number | string | RawHtml | undefined | null;
	'image-rendering'?: number | string | RawHtml | undefined | null;
	in2?: number | string | RawHtml | undefined | null;
	in?: string | RawHtml | undefined | null;
	intercept?: number | string | RawHtml | undefined | null;
	k1?: number | string | RawHtml | undefined | null;
	k2?: number | string | RawHtml | undefined | null;
	k3?: number | string | RawHtml | undefined | null;
	k4?: number | string | RawHtml | undefined | null;
	k?: number | string | RawHtml | undefined | null;
	kernelMatrix?: number | string | RawHtml | undefined | null;
	kernelUnitLength?: number | string | RawHtml | undefined | null;
	kerning?: number | string | RawHtml | undefined | null;
	keyPoints?: number | string | RawHtml | undefined | null;
	keySplines?: number | string | RawHtml | undefined | null;
	keyTimes?: number | string | RawHtml | undefined | null;
	lengthAdjust?: number | string | RawHtml | undefined | null;
	'letter-spacing'?: number | string | RawHtml | undefined | null;
	'lighting-color'?: number | string | RawHtml | undefined | null;
	limitingConeAngle?: number | string | RawHtml | undefined | null;
	local?: number | string | RawHtml | undefined | null;
	'marker-end'?: string | RawHtml | undefined | null;
	markerHeight?: number | string | RawHtml | undefined | null;
	'marker-mid'?: string | RawHtml | undefined | null;
	'marker-start'?: string | RawHtml | undefined | null;
	markerUnits?: number | string | RawHtml | undefined | null;
	markerWidth?: number | string | RawHtml | undefined | null;
	mask?: string | RawHtml | undefined | null;
	maskContentUnits?: number | string | RawHtml | undefined | null;
	maskUnits?: number | string | RawHtml | undefined | null;
	mathematical?: number | string | RawHtml | undefined | null;
	mode?: number | string | RawHtml | undefined | null;
	numOctaves?: number | string | RawHtml | undefined | null;
	offset?: number | string | RawHtml | undefined | null;
	opacity?: number | string | RawHtml | undefined | null;
	operator?: number | string | RawHtml | undefined | null;
	order?: number | string | RawHtml | undefined | null;
	orient?: number | string | RawHtml | undefined | null;
	orientation?: number | string | RawHtml | undefined | null;
	origin?: number | string | RawHtml | undefined | null;
	overflow?: number | string | RawHtml | undefined | null;
	'overline-position'?: number | string | RawHtml | undefined | null;
	'overline-thickness'?: number | string | RawHtml | undefined | null;
	'paint-order'?: number | string | RawHtml | undefined | null;
	'panose-1'?: number | string | RawHtml | undefined | null;
	path?: string | RawHtml | undefined | null;
	pathLength?: number | string | RawHtml | undefined | null;
	patternContentUnits?: string | RawHtml | undefined | null;
	patternTransform?: number | string | RawHtml | undefined | null;
	patternUnits?: string | RawHtml | undefined | null;
	'pointer-events'?: number | string | RawHtml | undefined | null;
	points?: string | RawHtml | undefined | null;
	pointsAtX?: number | string | RawHtml | undefined | null;
	pointsAtY?: number | string | RawHtml | undefined | null;
	pointsAtZ?: number | string | RawHtml | undefined | null;
	preserveAlpha?: number | string | RawHtml | undefined | null;
	preserveAspectRatio?: string | RawHtml | undefined | null;
	primitiveUnits?: number | string | RawHtml | undefined | null;
	r?: number | string | RawHtml | undefined | null;
	radius?: number | string | RawHtml | undefined | null;
	refX?: number | string | RawHtml | undefined | null;
	refY?: number | string | RawHtml | undefined | null;
	'rendering-intent'?: number | string | RawHtml | undefined | null;
	repeatCount?: number | string | RawHtml | undefined | null;
	repeatDur?: number | string | RawHtml | undefined | null;
	requiredExtensions?: number | string | RawHtml | undefined | null;
	requiredFeatures?: number | string | RawHtml | undefined | null;
	restart?: number | string | RawHtml | undefined | null;
	result?: string | RawHtml | undefined | null;
	rotate?: number | string | RawHtml | undefined | null;
	rx?: number | string | RawHtml | undefined | null;
	ry?: number | string | RawHtml | undefined | null;
	scale?: number | string | RawHtml | undefined | null;
	seed?: number | string | RawHtml | undefined | null;
	'shape-rendering'?: number | string | RawHtml | undefined | null;
	slope?: number | string | RawHtml | undefined | null;
	spacing?: number | string | RawHtml | undefined | null;
	specularConstant?: number | string | RawHtml | undefined | null;
	specularExponent?: number | string | RawHtml | undefined | null;
	speed?: number | string | RawHtml | undefined | null;
	spreadMethod?: string | RawHtml | undefined | null;
	startOffset?: number | string | RawHtml | undefined | null;
	stdDeviation?: number | string | RawHtml | undefined | null;
	stemh?: number | string | RawHtml | undefined | null;
	stemv?: number | string | RawHtml | undefined | null;
	stitchTiles?: number | string | RawHtml | undefined | null;
	'stop-color'?: string | RawHtml | undefined | null;
	'stop-opacity'?: number | string | RawHtml | undefined | null;
	'strikethrough-position'?: number | string | RawHtml | undefined | null;
	'strikethrough-thickness'?: number | string | RawHtml | undefined | null;
	string?: number | string | RawHtml | undefined | null;
	stroke?: string | RawHtml | undefined | null;
	'stroke-dasharray'?: string | RawHtml | number | undefined | null;
	'stroke-dashoffset'?: string | RawHtml | number | undefined | null;
	'stroke-linecap'?: 'butt' | 'round' | 'square' | 'inherit' | undefined | null;
	'stroke-linejoin'?: 'miter' | 'round' | 'bevel' | 'inherit' | undefined | null;
	'stroke-miterlimit'?: string | RawHtml | undefined | null;
	'stroke-opacity'?: number | string | RawHtml | undefined | null;
	'stroke-width'?: number | string | RawHtml | undefined | null;
	surfaceScale?: number | string | RawHtml | undefined | null;
	systemLanguage?: number | string | RawHtml | undefined | null;
	tableValues?: number | string | RawHtml | undefined | null;
	targetX?: number | string | RawHtml | undefined | null;
	targetY?: number | string | RawHtml | undefined | null;
	'text-anchor'?: string | RawHtml | undefined | null;
	'text-decoration'?: number | string | RawHtml | undefined | null;
	textLength?: number | string | RawHtml | undefined | null;
	'text-rendering'?: number | string | RawHtml | undefined | null;
	to?: number | string | RawHtml | undefined | null;
	transform?: string | RawHtml | undefined | null;
	u1?: number | string | RawHtml | undefined | null;
	u2?: number | string | RawHtml | undefined | null;
	'underline-position'?: number | string | RawHtml | undefined | null;
	'underline-thickness'?: number | string | RawHtml | undefined | null;
	unicode?: number | string | RawHtml | undefined | null;
	'unicode-bidi'?: number | string | RawHtml | undefined | null;
	'unicode-range'?: number | string | RawHtml | undefined | null;
	'units-per-em'?: number | string | RawHtml | undefined | null;
	'v-alphabetic'?: number | string | RawHtml | undefined | null;
	values?: string | RawHtml | undefined | null;
	'vector-effect'?: number | string | RawHtml | undefined | null;
	version?: string | RawHtml | undefined | null;
	'vert-adv-y'?: number | string | RawHtml | undefined | null;
	'vert-origin-x'?: number | string | RawHtml | undefined | null;
	'vert-origin-y'?: number | string | RawHtml | undefined | null;
	'v-hanging'?: number | string | RawHtml | undefined | null;
	'v-ideographic'?: number | string | RawHtml | undefined | null;
	viewBox?: string | RawHtml | undefined | null;
	viewTarget?: number | string | RawHtml | undefined | null;
	visibility?: number | string | RawHtml | undefined | null;
	'v-mathematical'?: number | string | RawHtml | undefined | null;
	widths?: number | string | RawHtml | undefined | null;
	'word-spacing'?: number | string | RawHtml | undefined | null;
	'writing-mode'?: number | string | RawHtml | undefined | null;
	x1?: number | string | RawHtml | undefined | null;
	x2?: number | string | RawHtml | undefined | null;
	x?: number | string | RawHtml | undefined | null;
	xChannelSelector?: string | RawHtml | undefined | null;
	'x-height'?: number | string | RawHtml | undefined | null;
	'xlink:actuate'?: string | RawHtml | undefined | null;
	'xlink:arcrole'?: string | RawHtml | undefined | null;
	'xlink:href'?: string | RawHtml | undefined | null;
	'xlink:role'?: string | RawHtml | undefined | null;
	'xlink:show'?: string | RawHtml | undefined | null;
	'xlink:title'?: string | RawHtml | undefined | null;
	'xlink:type'?: string | RawHtml | undefined | null;
	'xml:base'?: string | RawHtml | undefined | null;
	'xml:lang'?: string | RawHtml | undefined | null;
	xmlns?: string | RawHtml | undefined | null;
	'xmlns:xlink'?: string | RawHtml | undefined | null;
	'xml:space'?: string | RawHtml | undefined | null;
	y1?: number | string | RawHtml | undefined | null;
	y2?: number | string | RawHtml | undefined | null;
	y?: number | string | RawHtml | undefined | null;
	yChannelSelector?: string | RawHtml | undefined | null;
	z?: number | string | RawHtml | undefined | null;
	zoomAndPan?: string | RawHtml | undefined | null;

	// Allow data- attribute
	[key: `data-${string}`]: unknown;
}

export interface DefinedIntrinsicElements {
	// HTML
	a: AnchorHTMLAttributes;
	abbr: HTMLAttributes;
	address: HTMLAttributes;
	area: AreaHTMLAttributes;
	article: HTMLAttributes;
	aside: HTMLAttributes;
	audio: AudioHTMLAttributes;
	b: HTMLAttributes;
	base: BaseHTMLAttributes;
	bdi: HTMLAttributes;
	bdo: HTMLAttributes;
	big: HTMLAttributes;
	blockquote: BlockquoteHTMLAttributes;
	body: HTMLAttributes;
	br: HTMLAttributes;
	button: ButtonHTMLAttributes;
	canvas: CanvasHTMLAttributes;
	caption: HTMLAttributes;
	cite: HTMLAttributes;
	code: HTMLAttributes;
	col: ColHTMLAttributes;
	colgroup: ColgroupHTMLAttributes;
	data: DataHTMLAttributes;
	datalist: HTMLAttributes;
	dd: HTMLAttributes;
	del: DelHTMLAttributes;
	details: DetailsHTMLAttributes;
	dfn: HTMLAttributes;
	dialog: DialogHTMLAttributes;
	div: HTMLAttributes;
	dl: HTMLAttributes;
	dt: HTMLAttributes;
	em: HTMLAttributes;
	embed: EmbedHTMLAttributes;
	fieldset: FieldsetHTMLAttributes;
	figcaption: HTMLAttributes;
	figure: HTMLAttributes;
	footer: HTMLAttributes;
	form: FormHTMLAttributes;
	h1: HTMLAttributes;
	h2: HTMLAttributes;
	h3: HTMLAttributes;
	h4: HTMLAttributes;
	h5: HTMLAttributes;
	h6: HTMLAttributes;
	head: HTMLAttributes;
	header: HTMLAttributes;
	hgroup: HTMLAttributes;
	hr: HTMLAttributes;
	html: HtmlHTMLAttributes;
	i: HTMLAttributes;
	iframe: IframeHTMLAttributes;
	img: ImgHTMLAttributes;
	input: InputHTMLAttributes;
	ins: InsHTMLAttributes;
	kbd: HTMLAttributes;
	keygen: KeygenHTMLAttributes;
	label: LabelHTMLAttributes;
	legend: HTMLAttributes;
	li: LiHTMLAttributes;
	link: LinkHTMLAttributes;
	main: HTMLAttributes;
	map: MapHTMLAttributes;
	mark: HTMLAttributes;
	menu: MenuHTMLAttributes;
	menuitem: HTMLAttributes;
	meta: MetaHTMLAttributes;
	meter: MeterHTMLAttributes;
	nav: HTMLAttributes;
	noindex: HTMLAttributes; // https://en.wikipedia.org/wiki/Noindex#%3Cnoindex%3E_tag
	noscript: HTMLAttributes;
	object: ObjectHTMLAttributes;
	ol: OlHTMLAttributes;
	optgroup: OptgroupHTMLAttributes;
	option: OptionHTMLAttributes;
	output: OutputHTMLAttributes;
	p: HTMLAttributes;
	param: ParamHTMLAttributes;
	picture: HTMLAttributes;
	pre: HTMLAttributes;
	progress: ProgressHTMLAttributes;
	q: QuoteHTMLAttributes;
	rp: HTMLAttributes;
	rt: HTMLAttributes;
	ruby: HTMLAttributes;
	s: HTMLAttributes;
	samp: HTMLAttributes;
	slot: SlotHTMLAttributes;
	script: ScriptHTMLAttributes;
	section: HTMLAttributes;
	select: SelectHTMLAttributes;
	small: HTMLAttributes;
	source: SourceHTMLAttributes;
	span: HTMLAttributes;
	strong: HTMLAttributes;
	style: StyleHTMLAttributes;
	sub: HTMLAttributes;
	summary: HTMLAttributes;
	sup: HTMLAttributes;
	table: TableHTMLAttributes;
	tbody: HTMLAttributes;
	td: TdHTMLAttributes;
	textarea: TextareaHTMLAttributes;
	tfoot: HTMLAttributes;
	th: ThHTMLAttributes;
	thead: HTMLAttributes;
	time: TimeHTMLAttributes;
	title: HTMLAttributes;
	tr: HTMLAttributes;
	track: TrackHTMLAttributes;
	u: HTMLAttributes;
	ul: HTMLAttributes;
	var: HTMLAttributes;
	video: VideoHTMLAttributes;
	wbr: HTMLAttributes;

	// SVG
	svg: SVGAttributes;
	animate: SVGAttributes;
	circle: SVGAttributes;
	clipPath: SVGAttributes;
	defs: SVGAttributes;
	desc: SVGAttributes;
	ellipse: SVGAttributes;
	feBlend: SVGAttributes;
	feColorMatrix: SVGAttributes;
	feComponentTransfer: SVGAttributes;
	feComposite: SVGAttributes;
	feConvolveMatrix: SVGAttributes;
	feDiffuseLighting: SVGAttributes;
	feDisplacementMap: SVGAttributes;
	feDistantLight: SVGAttributes;
	feFlood: SVGAttributes;
	feFuncA: SVGAttributes;
	feFuncB: SVGAttributes;
	feFuncG: SVGAttributes;
	feFuncR: SVGAttributes;
	feGaussianBlur: SVGAttributes;
	feImage: SVGAttributes;
	feMerge: SVGAttributes;
	feMergeNode: SVGAttributes;
	feMorphology: SVGAttributes;
	feOffset: SVGAttributes;
	fePointLight: SVGAttributes;
	feSpecularLighting: SVGAttributes;
	feSpotLight: SVGAttributes;
	feTile: SVGAttributes;
	feTurbulence: SVGAttributes;
	filter: SVGAttributes;
	foreignObject: SVGAttributes;
	g: SVGAttributes;
	image: SVGAttributes;
	line: SVGAttributes;
	linearGradient: SVGAttributes;
	marker: SVGAttributes;
	mask: SVGAttributes;
	metadata: SVGAttributes;
	path: SVGAttributes;
	pattern: SVGAttributes;
	polygon: SVGAttributes;
	polyline: SVGAttributes;
	radialGradient: SVGAttributes;
	rect: SVGAttributes;
	stop: SVGAttributes;
	switch: SVGAttributes;
	symbol: SVGAttributes;
	text: SVGAttributes;
	textPath: SVGAttributes;
	tspan: SVGAttributes;
	use: SVGAttributes;
	view: SVGAttributes;
}

export interface IntrinsicElements extends DefinedIntrinsicElements {
	// Custom elements, like `<lunaria-tabs>`.
	[name: string]: HTMLAttributes;
}
