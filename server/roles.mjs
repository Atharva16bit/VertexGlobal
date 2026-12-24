export const roles=Object.freeze(['owner','manager','editor','sales','viewer']);
export const staffRoles=roles.filter(r=>r!=='owner');
const grants={
 owner:['overview','content','enquiries','customers','publish','owner'],
 manager:['overview','content','enquiries','customers','publish'],
 editor:['overview','content'],
 sales:['overview','enquiries'],
 viewer:['overview']
};
export function allows(role,permission){return Object.hasOwn(grants,role)&&grants[role].includes(permission);}
export function routePermission(route){
 if(route==='/api/admin/overview')return 'overview';
 if(route==='/api/admin/content'||route==='/api/admin/media'||route.startsWith('/api/admin/media/'))return 'content';
 if(route==='/api/admin/enquiries'||route.startsWith('/api/admin/enquiries/'))return 'enquiries';
 if(route==='/api/admin/customers'||route.startsWith('/api/admin/customers/'))return 'customers';
 if(['/api/admin/publish','/api/admin/releases','/api/admin/rollback'].includes(route))return 'publish';
 return 'owner';
}
