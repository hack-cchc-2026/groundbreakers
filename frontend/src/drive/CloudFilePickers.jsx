import React, {useCallback} from 'react'
import GoogleDrivePicker from './GoogleDrivePicker'
import OneDrivePicker from './OneDrivePicker'

export const cloudSourceName = {drive: 'Google Drive', onedrive: 'OneDrive'}

export default function CloudFilePickers({onImport, busy, setBusy, disabled}) {
  const googleBusy = useCallback(value => setBusy(value ? 'drive' : current => current === 'drive' ? '' : current), [setBusy])
  const oneDriveBusy = useCallback(value => setBusy(value ? 'onedrive' : current => current === 'onedrive' ? '' : current), [setBusy])
  return <>
    <GoogleDrivePicker disabled={disabled || busy === 'onedrive'} onBusy={googleBusy} onImport={files => onImport(files, 'drive')}/>
    <OneDrivePicker disabled={disabled || busy === 'drive'} onBusy={oneDriveBusy} onImport={files => onImport(files, 'onedrive')}/>
  </>
}
