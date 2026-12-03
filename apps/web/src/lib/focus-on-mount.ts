/** A stable ref callback: the element takes focus when it mounts. For a button that replaces the one just pressed
 *  (quiz "Next"), so keyboard focus is not dropped to the page body. */
export function focusOnMount(el: HTMLElement | null): void {
  el?.focus()
}
