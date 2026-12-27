"use client";
import {useEffect} from "react";
export default function NotifyMount(){useEffect(()=>{const s=document.createElement("script");s.src="/app-notify.js";s.dataset.app="FreeChat Uncensored";document.body.appendChild(s);},[]);return null;}
