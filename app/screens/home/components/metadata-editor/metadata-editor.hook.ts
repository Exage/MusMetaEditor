import { useState } from 'react'

export function useMetadataEditorHook() {
  const [currentTab, setCurrentTab] = useState<'single' | 'album'>('single')

  return {
    currentTab,
    setCurrentTab,
  }
}
