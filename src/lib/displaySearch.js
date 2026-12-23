// Fold accents for discovery only. Never use display text to compare identities.
export function displaySearch(value){
  return String(value??"").trim().toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g,"").replace(/[’‘]/g,"'").replace(/\s+/g," ");
}
