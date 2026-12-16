import { apiFetch } from "../service/apiFetch";

function GetAllWorkspace() {
   
    apiFetch("http://localhost:9091/api/v1/work-space")
}