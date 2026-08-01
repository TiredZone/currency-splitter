// @vitest-environment happy-dom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import App from './App.tsx'

/** The counter transaction, typed the way it would be typed in the shop. */
async function ringUp(bill: string, paidUsd: string) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Bill'), bill)
  await user.type(screen.getByLabelText('in USD'), paidUsd)
  return user
}

const headline = () => document.querySelector('.headline__primary')?.textContent
const subline = () => document.querySelector('.headline__secondary')?.textContent
const usdSide = () => document.querySelectorAll('.split__side')[0] as HTMLElement
const lbpSide = () => document.querySelectorAll('.split__side')[1] as HTMLElement
const notesIn = (side: HTMLElement) =>
  [...side.querySelectorAll('.note-list__item')].map((n) => n.textContent?.replace(/\s+/g, ''))

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(cleanup)

describe('opening the app', () => {
  it('starts blank and asks for input', () => {
    render(<App />)
    expect(headline()).toBe('—')
    expect(subline()).toMatch(/enter the bill/i)
  })

  it('shows the default rate', () => {
    render(<App />)
    expect(screen.getByRole('button', { name: /rate/i }).textContent).toContain('90,000')
  })
})

describe('the counter transaction: 200,000 L bill, $100 handed over', () => {
  it('shows the change in both currencies', async () => {
    render(<App />)
    await ringUp('200000', '100')
    expect(headline()).toBe('$97.78')
    expect(subline()).toBe('8,800,000 L')
  })

  it('recommends $95 plus 250,000 L and names the notes', async () => {
    render(<App />)
    await ringUp('200000', '100')

    expect(within(usdSide()).getAllByText('$95').length).toBeGreaterThan(0)
    expect(notesIn(usdSide())).toEqual(['$50×1', '$20×2', '$5×1'])

    expect(within(lbpSide()).getByText('250,000 L')).toBeTruthy()
    expect(notesIn(lbpSide())).toEqual(['100k×2', '50k×1'])

    expect(document.querySelector('.kept')?.textContent).toMatch(/settles exactly/i)
  })

  it('accepts the k shorthand for the bill', async () => {
    render(<App />)
    await ringUp('200k', '100')
    expect(headline()).toBe('$97.78')
  })
})

describe('typing an amount', () => {
  it('groups thousands live in the bill field', async () => {
    render(<App />)
    const user = userEvent.setup()
    const bill = screen.getByLabelText('Bill') as HTMLInputElement

    await user.type(bill, '200000')
    expect(bill.value).toBe('200,000')
  })

  it('leaves the caret where the typing was, not at the end', async () => {
    render(<App />)
    const user = userEvent.setup()
    const bill = screen.getByLabelText('Bill') as HTMLInputElement

    await user.type(bill, '200000')
    // Type into the middle: "200|,000"
    await user.type(bill, '9', { initialSelectionStart: 3, initialSelectionEnd: 3 })

    // "2009,000" regroups to "2,009,000", and the caret stays just after the 9.
    expect(bill.value).toBe('2,009,000')
    expect(bill.selectionStart).toBe(5)
  })

  it('backspacing over a separator removes the digit behind it', async () => {
    render(<App />)
    const user = userEvent.setup()
    const bill = screen.getByLabelText('Bill') as HTMLInputElement

    await user.type(bill, '200000')
    // Caret just after the separator: "200,|000"
    await user.type(bill, '{Backspace}', { initialSelectionStart: 4, initialSelectionEnd: 4 })

    // The separator is not a character you can delete, so the 0 in front goes.
    expect(bill.value).toBe('20,000')
    expect(bill.selectionStart).toBe(2)
  })

  it('groups the lira the customer paid', async () => {
    render(<App />)
    const user = userEvent.setup()
    const paid = screen.getByLabelText('in LBP') as HTMLInputElement

    await user.type(paid, '1500000')
    expect(paid.value).toBe('1,500,000')
  })

  it('groups the rate while it is being edited', async () => {
    render(<App />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: /rate/i }))
    const input = screen.getByLabelText(/exchange rate/i) as HTMLInputElement
    expect(input.value).toBe('90,000')

    await user.clear(input)
    await user.type(input, '89500')
    expect(input.value).toBe('89,500')
  })
})

describe('overriding the USD side', () => {
  it('moves the lira side when you step the dollars down', async () => {
    render(<App />)
    const user = await ringUp('200000', '100')

    await user.click(screen.getByRole('button', { name: '−5' }))

    expect(within(usdSide()).getAllByText('$90').length).toBeGreaterThan(0)
    expect(within(lbpSide()).getByText('700,000 L')).toBeTruthy()
    expect(document.querySelector('.kept')?.textContent).toMatch(/settles exactly/i)
  })

  it('offers a way back to the recommendation', async () => {
    render(<App />)
    const user = await ringUp('200000', '100')

    await user.click(screen.getByRole('button', { name: '−1' }))
    const back = screen.getByRole('button', { name: /back to best split/i })
    await user.click(back)

    expect(within(usdSide()).getAllByText('$95').length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /back to best split/i })).toBeNull()
  })

  it('drops a stale override when the next customer is rung up', async () => {
    render(<App />)
    const user = await ringUp('200000', '100')
    await user.click(screen.getByRole('button', { name: '−5' }))
    expect(within(usdSide()).getAllByText('$90').length).toBeGreaterThan(0)

    await user.clear(screen.getByLabelText('Bill'))
    await user.type(screen.getByLabelText('Bill'), '600000')

    // Back on the recommendation for the new amount, not still on $90.
    expect(screen.queryByRole('button', { name: /back to best split/i })).toBeNull()
    expect(within(usdSide()).getAllByText('$90').length).toBeGreaterThan(0)
    expect(within(lbpSide()).getByText('300,000 L')).toBeTruthy()
  })
})

describe('mixed and reversed payments', () => {
  it('handles a customer paying with both currencies', async () => {
    render(<App />)
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Bill'), '500000')
    await user.type(screen.getByLabelText('in USD'), '5')
    await user.type(screen.getByLabelText('in LBP'), '100000')

    // 5 x 90,000 + 100,000 - 500,000 = 50,000 L
    expect(subline()).toBe('50,000 L')
    expect(within(lbpSide()).getByText('50,000 L')).toBeTruthy()
  })

  it('says when the customer still owes money', async () => {
    render(<App />)
    await ringUp('500000', '5')
    expect(document.querySelector('.headline--owed')).toBeTruthy()
    expect(headline()).toBe('50,000 L')
  })

  it('says when the payment is exact', async () => {
    render(<App />)
    await ringUp('180000', '2')
    expect(document.querySelector('.headline--exact')).toBeTruthy()
    expect(headline()).toMatch(/no change/i)
  })

  it('prices a bill entered in dollars', async () => {
    render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'USD' }))
    await user.type(screen.getByLabelText('Bill'), '2.22')
    await user.type(screen.getByLabelText('in USD'), '100')
    expect(subline()).toBe('8,800,200 L')
  })
})

describe('running out of notes', () => {
  it('routes around a note that is switched off', async () => {
    render(<App />)
    const user = await ringUp('200000', '100')
    expect(notesIn(lbpSide())).toEqual(['100k×2', '50k×1'])

    await user.click(screen.getByRole('button', { name: /^100k/ }))

    for (const note of notesIn(lbpSide()) ?? []) {
      expect(note).not.toMatch(/^100k/)
    }
    expect(document.querySelector('.kept')?.textContent).toMatch(/settles exactly/i)
  })

  it('warns and offers an overshoot when the drawer cannot make the rest', async () => {
    render(<App />)
    const user = await ringUp('200000', '100')

    for (const label of [/^5k/, /^10k/, /^20k/, /^50k/]) {
      await user.click(screen.getByRole('button', { name: label }))
    }
    // Only 100k notes left, so the lira side can only move in 100,000 steps.
    await user.click(screen.getByRole('button', { name: '+1' }))
    await user.click(screen.getByRole('button', { name: '+1' }))

    expect(document.querySelector('.kept--warn')).toBeTruthy()
    expect(document.querySelector('.alt')?.textContent).toMatch(/hand over a bit more/i)
  })

  it('remembers switched-off notes across a reload', async () => {
    const { unmount } = render(<App />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /^50k/ }))
    unmount()

    render(<App />)
    expect(screen.getByRole('button', { name: /^50k/ }).getAttribute('aria-pressed')).toBe('false')
  })
})

describe('clearing', () => {
  it('wipes the customer but keeps the rate and the drawer', async () => {
    render(<App />)
    const user = await ringUp('200000', '100')
    await user.click(screen.getByRole('button', { name: /^20k/ }))

    await user.click(screen.getByRole('button', { name: /^clear$/i }))

    expect(headline()).toBe('—')
    expect((screen.getByLabelText('Bill') as HTMLInputElement).value).toBe('')
    expect((screen.getByLabelText('in USD') as HTMLInputElement).value).toBe('')
    expect(screen.getByRole('button', { name: /^20k/ }).getAttribute('aria-pressed')).toBe('false')
  })
})

describe('editing the rate', () => {
  it('re-prices the change and survives a reload', async () => {
    const { unmount } = render(<App />)
    const user = await ringUp('200000', '100')

    await user.click(screen.getByRole('button', { name: /rate/i }))
    const input = screen.getByLabelText(/exchange rate/i)
    await user.clear(input)
    await user.type(input, '100000{Enter}')

    // 100 x 100,000 - 200,000 = 9,800,000 L
    expect(subline()).toBe('9,800,000 L')

    unmount()
    render(<App />)
    expect(screen.getByRole('button', { name: /rate/i }).textContent).toContain('100,000')
  })
})
