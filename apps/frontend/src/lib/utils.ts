export function formatJoinDate(date: Date | string): string {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const d = new Date(date);
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export function getRandomId() {
  return Math.random().toString(36).substr(2, 9);
}

export function formatRemarkDate(date: Date | string): string {
  const d = new Date(date);
  const now = new Date();
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  const day = d.getDate();
  const month = months[d.getMonth()];
  const showYear = d.getFullYear() !== now.getFullYear();
  let hours = d.getHours();
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  const minutes = d.getMinutes().toString().padStart(2, "0");
  return `${day} ${month}${showYear ? ` ${d.getFullYear()}` : ""} @ ${hours}:${minutes}${ampm}`;
}