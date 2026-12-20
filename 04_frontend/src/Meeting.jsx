import React from 'react'

export default function Meeting(){
  const still=window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const description="Cuatro profesionales sentados alrededor de una mesa revisan los planos y la maqueta del proyecto."
  if(still)return <img alt={description} className="meeting" src="/reunion.webp"/>
  return <video className="meeting" aria-label={description} autoPlay muted playsInline
    poster="/reunion.webp" src="/reunion.mp4"/>
}
