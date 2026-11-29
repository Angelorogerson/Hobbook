import { describe, it, expect, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { makeEvent } from '@/test/fixtures'
import type { SportEvent } from '@/api/eventApi'
import ManageMenu, { manageActions } from './ManageMenu'

const series = { _id: 'g1', name: 'Korb', weekday: 3 } as unknown as SportEvent['series']

function renderMenu(event: SportEvent, compact = true, onCancel = vi.fn()) {
  const isActive = event.status === 'open' || event.status === 'full'
  render(
    <MemoryRouter>
      <button type="button">davor</button>
      <ManageMenu event={event} canManage isActive={isActive} isSeries={!!event.series} compact={compact} onCancel={onCancel} />
    </MemoryRouter>
  )
  return onCancel
}

const names = (menu: HTMLElement) => within(menu).getAllByRole('menuitem').map((el) => el.textContent?.trim())

describe('manageActions', () => {
  it('follows the rules of the page', () => {
    expect(manageActions({ canManage: false, isActive: true, isSeries: false })).toEqual([])
    expect(manageActions({ canManage: true, isActive: true, isSeries: false })).toEqual(['edit', 'again', 'poster', 'cancel'])
    expect(manageActions({ canManage: true, isActive: true, isSeries: true })).toEqual(['edit', 'poster', 'cancel'])
    expect(manageActions({ canManage: true, isActive: false, isSeries: false })).toEqual(['again'])
    expect(manageActions({ canManage: true, isActive: false, isSeries: true })).toEqual([])
  })
})

describe('ManageMenu on phones', () => {
  it('opens and closes with a click, Escape closes and focus returns to the button', async () => {
    const user = userEvent.setup()
    renderMenu(makeEvent())
    const button = screen.getByRole('button', { name: 'Verwalten' })
    expect(button).toHaveAttribute('aria-haspopup', 'menu')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await user.click(button)
    const menu = screen.getByRole('menu', { name: 'Verwalten' })
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(names(menu)).toEqual(['Bearbeiten', 'Nochmal veranstalten', 'Aushang drucken', 'Absagen'])
    // Focus moves into the menu; arrow keys walk through it.
    expect(within(menu).getByRole('menuitem', { name: 'Bearbeiten' })).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(within(menu).getByRole('menuitem', { name: 'Nochmal veranstalten' })).toHaveFocus()
    await user.keyboard('{ArrowUp}{ArrowUp}')
    expect(within(menu).getByRole('menuitem', { name: 'Absagen' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(button).toHaveFocus()
    expect(button).toHaveAttribute('aria-expanded', 'false')

    await user.click(button)
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await user.click(button)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    // A click elsewhere closes it too.
    await user.click(button)
    await user.click(screen.getByRole('button', { name: 'davor' }))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('links to the edit form, the copy and the poster', async () => {
    const user = userEvent.setup()
    renderMenu(makeEvent({ _id: 'e7' }))
    await user.click(screen.getByRole('button', { name: 'Verwalten' }))
    expect(screen.getByRole('menuitem', { name: 'Bearbeiten' })).toHaveAttribute('href', '/events/e7/bearbeiten')
    expect(screen.getByRole('menuitem', { name: 'Nochmal veranstalten' })).toHaveAttribute('href', '/events/neu?kopie=e7')
    expect(screen.getByRole('menuitem', { name: 'Aushang drucken' })).toHaveAttribute('href', '/events/e7/aushang')
  })

  it('offers no "Nochmal veranstalten" for a weekly game', async () => {
    const user = userEvent.setup()
    renderMenu(makeEvent({ series }))
    await user.click(screen.getByRole('button', { name: 'Verwalten' }))
    expect(names(screen.getByRole('menu'))).toEqual(['Bearbeiten', 'Aushang drucken', 'Absagen'])
  })

  it('offers no poster, edit or cancel for a cancelled event', async () => {
    const user = userEvent.setup()
    renderMenu(makeEvent({ status: 'cancelled' }))
    await user.click(screen.getByRole('button', { name: 'Verwalten' }))
    expect(names(screen.getByRole('menu'))).toEqual(['Nochmal veranstalten'])
  })

  it('renders nothing when no action is left', () => {
    renderMenu(makeEvent({ status: 'cancelled', series }))
    expect(screen.queryByRole('button', { name: 'Verwalten' })).not.toBeInTheDocument()
  })

  it('"Absagen" closes the menu and asks for the cancel dialog', async () => {
    const user = userEvent.setup()
    const onCancel = renderMenu(makeEvent())
    await user.click(screen.getByRole('button', { name: 'Verwalten' }))
    await user.click(screen.getByRole('menuitem', { name: 'Absagen' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Verwalten' })).toHaveFocus()
  })
})

describe('ManageMenu on desktop', () => {
  it('shows the actions directly as links and a button, without a menu button', () => {
    renderMenu(makeEvent({ _id: 'e7' }), false)
    expect(screen.queryByRole('button', { name: 'Verwalten' })).not.toBeInTheDocument()
    const group = screen.getByRole('group', { name: 'Verwalten' })
    expect(within(group).getByRole('link', { name: 'Bearbeiten' })).toHaveAttribute('href', '/events/e7/bearbeiten')
    expect(within(group).getByRole('link', { name: 'Nochmal veranstalten' })).toBeInTheDocument()
    expect(within(group).getByRole('link', { name: 'Aushang drucken' })).toBeInTheDocument()
    expect(within(group).getByRole('button', { name: 'Absagen' })).toBeInTheDocument()
  })
})
