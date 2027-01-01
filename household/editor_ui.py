"""Navigate contextual editor controls through visible UI in browser acceptance."""
def editor_tab(page, name):
    drawer = page.get_by_role('button', name='Show properties', exact=True)
    if drawer.is_visible():
        drawer.click()
    page.get_by_role('navigation', name='Editing tools', exact=True).get_by_role('button', name=name, exact=True).click()


def editor_layers(page):
    drawer = page.get_by_role('button', name='Show layers', exact=True)
    if drawer.is_visible():
        drawer.click()


def accept_editor_discard(page):
    # Existing layer suites intentionally leave unapplied trial edits behind.
    # The dedicated workspace suite verifies cancellation preserves those edits.
    def confirm(dialog):
        assert dialog.type == 'confirm' and dialog.message.startswith('Discard unapplied'), dialog.message
        dialog.accept()
    page.on('dialog', confirm)
