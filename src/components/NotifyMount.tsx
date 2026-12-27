"use client";
import {useEffect} from "react";
export default function NotifyMount(){useEffect(()=>{const s=document.createElement("script");s.src="/app-notify.js";s.dataset.app="Anthony Uncensored";document.body.appendChild(s);},[]);return null;}
