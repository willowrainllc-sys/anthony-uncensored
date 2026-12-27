"use client";
import {useEffect} from "react";
// Shared Anthony+FreeChat repo: derive the app label from the host so one
// component serves both brands without clobbering each other.
export default function NotifyMount(){useEffect(()=>{const s=document.createElement("script");s.src="/app-notify.js";s.dataset.app=location.hostname.includes("freechat")?"FreeChat Uncensored":"Anthony Uncensored";document.body.appendChild(s);},[]);return null;}
