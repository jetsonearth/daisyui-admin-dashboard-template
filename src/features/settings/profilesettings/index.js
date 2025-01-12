import moment from "moment-timezone"
import { useEffect, useState } from "react"
import { useDispatch } from "react-redux"
import TitleCard from "../../../components/Cards/TitleCard"
import { showNotification } from '../../common/headerSlice'
import InputText from '../../../components/Input/InputText'
import TextAreaInput from '../../../components/Input/TextAreaInput'
import ToogleInput from '../../../components/Input/ToogleInput'
import { userSettingsService } from '../../../services/userSettingsService'

function ProfileSettings(){
    const [userSettings, setUserSettings] = useState(null)
    const [timezones, setTimezones] = useState([])
    const [selectedTimezone, setSelectedTimezone] = useState('')
    const dispatch = useDispatch()

    useEffect(() => {
        // Load timezones
        setTimezones(moment.tz.names())
        
        // Load user settings
        const loadUserSettings = async () => {
            try {
                const settings = await userSettingsService.getUserSettings()
                setUserSettings(settings)
                setSelectedTimezone(settings.timezone || moment.tz.guess())
            } catch (error) {
                console.error('Error loading user settings:', error)
                dispatch(showNotification({message : "Error loading settings", status : 0}))
            }
        }
        loadUserSettings()
    }, [])

    // Call API to update profile settings changes
    const updateProfile = async () => {
        try {
            await userSettingsService.updateUserSettings({
                ...userSettings,
                timezone: selectedTimezone
            })
            dispatch(showNotification({message : "Profile Updated", status : 1}))
        } catch (error) {
            console.error('Error updating settings:', error)
            dispatch(showNotification({message : "Error updating profile", status : 0}))
        }
    }

    const updateFormValue = ({updateType, value}) => {
        if (updateType === 'timezone') {
            setSelectedTimezone(value)
        }
        // Handle other form updates...
    }

    return(
        <>
            <TitleCard title="Profile Settings" topMargin="mt-2">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <InputText labelTitle="Name" defaultValue={userSettings?.name || ''} updateFormValue={updateFormValue}/>
                    <InputText labelTitle="Email Id" defaultValue={userSettings?.email || ''} updateFormValue={updateFormValue}/>
                    <InputText labelTitle="Title" defaultValue="UI/UX Designer" updateFormValue={updateFormValue}/>
                    <InputText labelTitle="Place" defaultValue="California" updateFormValue={updateFormValue}/>
                    <TextAreaInput labelTitle="About" defaultValue={userSettings?.bio || ''} updateFormValue={updateFormValue}/>
                </div>
                <div className="divider" ></div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <InputText labelTitle="Language" defaultValue="English" updateFormValue={updateFormValue}/>
                    <div className="form-control w-full">
                        <label className="label">
                            <span className="label-text">Timezone</span>
                        </label>
                        <select 
                            className="select select-bordered w-full"
                            value={selectedTimezone}
                            onChange={(e) => updateFormValue({updateType: 'timezone', value: e.target.value})}
                        >
                            <option value="">Select Timezone</option>
                            {timezones.map((tz) => (
                                <option key={tz} value={tz}>{tz}</option>
                            ))}
                        </select>
                    </div>
                    <ToogleInput updateType="syncData" labelTitle="Sync Data" defaultValue={userSettings?.automated_trade_logging || false} updateFormValue={updateFormValue}/>
                </div>

                <div className="mt-16">
                    <button className="btn btn-primary float-right" onClick={() => updateProfile()}>Update</button>
                </div>
            </TitleCard>
        </>
    )
}

export default ProfileSettings