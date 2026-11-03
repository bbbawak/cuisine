import React,{useState} from 'react';
import {Text} from 'react-native';
import {Button} from '@/kit/Button';
import {useTheme} from '@/theme/ThemeProvider';
import * as Camera from 'expo-camera';
export function DeviceCheck(){const {colors}=useTheme();const [note,setNote]=useState('Camera and microphone stay off until you choose to turn them on.');const [busy,setBusy]=useState(false);async function check(){setBusy(true);try{const camera=await Camera.requestCameraPermissionsAsync();const microphone=await Camera.requestMicrophonePermissionsAsync();setNote(camera.granted&&microphone.granted?'Camera and microphone permissions are ready. Nothing is being broadcast.':'Allow camera and microphone access in device settings to publish live video. You can still listen.');}catch{setNote('Device permissions could not be checked. You can try again or join with devices off.');}finally{setBusy(false);}}return <><Button label="Check camera and microphone" variant="secondary" loading={busy} onPress={check}/><Text style={{color:colors.textMuted,lineHeight:21}}>{note}</Text></>;}
